import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { AiTutorMessage, AiTutorThread } from '@/types/database';

export type TutorMode =
  | 'meaning'
  | 'grammar'
  | 'compare'
  | 'examples'
  | 'mistake_explain'
  | 'dialogue'
  | 'general';

export const tutorService = {
  async listThreads(): Promise<AiTutorThread[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('ai_tutor_threads')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(30);
    if (error) throw new Error(error.message);
    return (data ?? []) as AiTutorThread[];
  },

  async getMessages(threadId: string): Promise<AiTutorMessage[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('ai_tutor_messages')
      .select('*')
      .eq('thread_id', threadId)
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as AiTutorMessage[];
  },

  async sendMessage(params: {
    threadId?: string;
    vocabularyId?: string;
    mode: TutorMode;
    message: string;
    contextWord?: string;
  }): Promise<{
    thread_id: string;
    message: AiTutorMessage;
    quota: { used: number; limit: number; remaining: number };
  }> {
    if (!isSupabaseConfigured()) {
      throw new Error('Chưa cấu hình Supabase. AI Tutor yêu cầu Edge Function ai-tutor và OPENAI_API_KEY.');
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('ai-tutor', {
      body: {
        thread_id: params.threadId,
        vocabulary_id: params.vocabularyId,
        mode: params.mode,
        message: params.message,
        context_word: params.contextWord,
      },
    });

    if (error) throw new Error(error.message);
    if (!data?.ok) {
      throw new Error(data?.error?.message || 'AI Tutor gặp sự cố khi xử lý yêu cầu.');
    }
    return data;
  },
};
