import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { AccentType, AudioRecording, PronunciationAttempt } from '@/types/database';

export interface TtsResponse {
  ok: true;
  cached: boolean;
  audio_url: string;
  voice_name: string;
  accent: AccentType;
  speech_rate: number;
}

export const speechService = {
  async generateSpeech(params: {
    vocabularyId?: string;
    text: string;
    accent: AccentType;
    speechRate: number;
    partOfSpeech?: string;
  }): Promise<TtsResponse> {
    if (!isSupabaseConfigured()) {
      throw new Error('Chưa cấu hình Supabase. Không thể gọi Azure Text-to-Speech.');
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('generate-speech', {
      body: {
        vocabulary_id: params.vocabularyId,
        text: params.text,
        accent: params.accent,
        speech_rate: params.speechRate,
        part_of_speech: params.partOfSpeech ?? '',
      },
    });

    if (error) {
      throw new Error(error.message || 'Lỗi kết nối dịch vụ phát âm Azure TTS.');
    }
    if (!data?.ok || !data?.audio_url) {
      throw new Error(
        data?.error?.message ||
          'Azure Text-to-Speech hiện chưa khả dụng hoặc chưa được cấu hình.',
      );
    }
    return data as TtsResponse;
  },

  async assessPronunciation(params: {
    wavBlob: Blob;
    referenceText: string;
    accent: AccentType;
    vocabularyId?: string;
    durationMs: number;
  }): Promise<{ attempt: PronunciationAttempt; recording_url: string | null }> {
    if (!isSupabaseConfigured()) {
      throw new Error('Chưa cấu hình Supabase. Không thể gửi bài thu âm tới Azure Pronunciation Assessment.');
    }

    const supabase = getSupabaseClient();
    const formData = new FormData();
    formData.append('audio', params.wavBlob, 'recording.wav');
    formData.append('reference_text', params.referenceText);
    formData.append('accent', params.accent);
    formData.append('duration_ms', String(params.durationMs));
    if (params.vocabularyId) {
      formData.append('vocabulary_id', params.vocabularyId);
    }

    const { data, error } = await supabase.functions.invoke('assess-pronunciation', {
      body: formData,
    });

    if (error) {
      throw new Error(
        error.message || 'Không thể kết nối Edge Function chấm phát âm Azure.',
      );
    }
    if (!data?.ok) {
      throw new Error(
        data?.error?.message || 'Dịch vụ chấm phát âm Azure trả về lỗi hoặc chưa được cấu hình.',
      );
    }

    return {
      attempt: data.attempt as PronunciationAttempt,
      recording_url: (data.recording_url as string | null) ?? null,
    };
  },

  async listPronunciationHistory(vocabularyId?: string): Promise<PronunciationAttempt[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    let query = supabase
      .from('pronunciation_attempts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    if (vocabularyId) {
      query = query.eq('vocabulary_id', vocabularyId);
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []) as PronunciationAttempt[];
  },

  async listAudioRecordings(): Promise<AudioRecording[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('audio_recordings')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return (data ?? []) as AudioRecording[];
  },

  async getSignedRecordingUrl(storagePath: string): Promise<string> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.storage
      .from('user-recordings')
      .createSignedUrl(storagePath, 3600);
    if (error || !data?.signedUrl) {
      throw new Error(error?.message ?? 'Không thể tạo URL nghe lại bản thu.');
    }
    return data.signedUrl;
  },

  async deleteAudioRecording(recordingId: string, storagePath: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error: storageErr } = await supabase.storage
      .from('user-recordings')
      .remove([storagePath]);
    if (storageErr) throw new Error(storageErr.message);

    const { error: dbErr } = await supabase
      .from('audio_recordings')
      .delete()
      .eq('id', recordingId);
    if (dbErr) throw new Error(dbErr.message);
  },
};
