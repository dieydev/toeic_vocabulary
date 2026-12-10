import { buildCorsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { logEvent } from '../_shared/logger.ts';
import { GenerateSpeechRequestSchema } from '../_shared/schemas.ts';
import { requireAuthenticatedUser } from '../_shared/supabase.ts';
import { recordAiUsage } from '../_shared/usage.ts';

const VOICE_MAP: Record<'en-US' | 'en-GB', string> = {
  'en-US': 'en-US-AriaNeural',
  'en-GB': 'en-GB-SoniaNeural',
};

function escapeXml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: buildCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return errorResponse(req, 'METHOD_NOT_ALLOWED', 'Chỉ hỗ trợ POST.', 405);
  }

  const startedAt = Date.now();
  try {
    const { user, userClient, adminClient } = await requireAuthenticatedUser(req);
    const body = await req.json();
    const parsed = GenerateSpeechRequestSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(req, 'VALIDATION_ERROR', 'Tham số phát âm không hợp lệ.', 400, parsed.error.flatten());
    }

    const { text, accent, speech_rate, part_of_speech, vocabulary_id } = parsed.data;
    const voiceName = VOICE_MAP[accent];
    const normalizedRate = Number(speech_rate.toFixed(2));
    const textHash = await sha256Hex(`${text.trim().toLowerCase()}|${part_of_speech}`);

    // 1. Check existing cached audio in word_audio
    const { data: cachedAudio } = await userClient
      .from('word_audio')
      .select('id, storage_path, mime_type')
      .eq('text_hash', textHash)
      .eq('accent', accent)
      .eq('voice_name', voiceName)
      .eq('speech_rate', normalizedRate)
      .eq('part_of_speech', part_of_speech)
      .maybeSingle();

    if (cachedAudio?.storage_path) {
      const { data: signed, error: signErr } = await adminClient.storage
        .from('tts-cache')
        .createSignedUrl(cachedAudio.storage_path, 3600);

      if (!signErr && signed?.signedUrl) {
        return jsonResponse(req, {
          ok: true,
          cached: true,
          audio_url: signed.signedUrl,
          voice_name: voiceName,
          accent,
          speech_rate: normalizedRate,
        });
      }
    }

    // 2. Call Azure AI Speech TTS
    const azureKey = Deno.env.get('AZURE_SPEECH_KEY');
    const azureRegion = Deno.env.get('AZURE_SPEECH_REGION');

    if (!azureKey || !azureRegion || azureKey === 'your-azure-speech-subscription-key') {
      await recordAiUsage(adminClient, {
        userId: user.id,
        feature: 'generate-speech',
        provider: 'azure_tts',
        modelOrVoice: voiceName,
        charactersCount: text.length,
        status: 'unconfigured',
        latencyMs: Date.now() - startedAt,
        errorMessage: 'AZURE_SPEECH_KEY hoặc AZURE_SPEECH_REGION chưa được cấu hình.',
      });
      return errorResponse(
        req,
        'AZURE_TTS_UNCONFIGURED',
        'Azure Text-to-Speech chưa được cấu hình trên Supabase Secrets (AZURE_SPEECH_KEY, AZURE_SPEECH_REGION).',
        503,
      );
    }

    const ratePercent = Math.round((normalizedRate - 1) * 100);
    const rateAttr = `${ratePercent >= 0 ? '+' : ''}${ratePercent}%`;
    const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${accent}">
      <voice name="${voiceName}">
        <prosody rate="${rateAttr}">${escapeXml(text)}</prosody>
      </voice>
    </speak>`;

    const ttsUrl = `https://${azureRegion}.tts.speech.microsoft.com/cognitiveservices/v1`;
    const ttsRes = await fetch(ttsUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(15_000),
      headers: {
        'Ocp-Apim-Subscription-Key': azureKey,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-96kbitrate-mono-mp3',
        'User-Agent': 'TOEIC-Vocabulary-AI',
      },
      body: ssml,
    });

    if (!ttsRes.ok) {
      const errDetail = await ttsRes.text().catch(() => '');
      await recordAiUsage(adminClient, {
        userId: user.id,
        feature: 'generate-speech',
        provider: 'azure_tts',
        modelOrVoice: voiceName,
        charactersCount: text.length,
        status: 'error',
        latencyMs: Date.now() - startedAt,
        errorMessage: `HTTP ${ttsRes.status}: ${errDetail.slice(0, 300)}`,
      });
      return errorResponse(
        req,
        'AZURE_TTS_FAILED',
        `Azure Text-to-Speech trả lỗi HTTP ${ttsRes.status}.`,
        502,
      );
    }

    const audioBuffer = await ttsRes.arrayBuffer();
    const storagePath = `${user.id}/${textHash}_${accent}_${normalizedRate}.mp3`;

    const { error: uploadErr } = await adminClient.storage
      .from('tts-cache')
      .upload(storagePath, audioBuffer, {
        contentType: 'audio/mpeg',
        upsert: true,
      });

    if (uploadErr) {
      return errorResponse(req, 'STORAGE_ERROR', `Không thể lưu cache audio: ${uploadErr.message}`, 500);
    }

    await adminClient.from('word_audio').upsert(
      {
        vocabulary_id: vocabulary_id ?? null,
        owner_id: user.id,
        text_content: text,
        text_hash: textHash,
        accent,
        voice_name: voiceName,
        part_of_speech,
        speech_rate: normalizedRate,
        storage_path: storagePath,
        mime_type: 'audio/mpeg',
        provider: 'azure_tts',
      },
      { onConflict: 'text_hash,accent,voice_name,speech_rate,part_of_speech' },
    );

    const { data: signed, error: signErr } = await adminClient.storage
      .from('tts-cache')
      .createSignedUrl(storagePath, 3600);

    if (signErr || !signed?.signedUrl) {
      return errorResponse(req, 'STORAGE_SIGN_ERROR', 'Không thể tạo URL phát audio.', 500);
    }

    await recordAiUsage(adminClient, {
      userId: user.id,
      feature: 'generate-speech',
      provider: 'azure_tts',
      modelOrVoice: voiceName,
      charactersCount: text.length,
      estimatedCostUsd: Number(((text.length / 1_000_000) * 16).toFixed(6)),
      status: 'success',
      latencyMs: Date.now() - startedAt,
    });

    return jsonResponse(req, {
      ok: true,
      cached: false,
      audio_url: signed.signedUrl,
      voice_name: voiceName,
      accent,
      speech_rate: normalizedRate,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = msg.startsWith('UNAUTHORIZED') ? 401 : 500;
    logEvent('generate-speech', 'error', 'unhandled_error', { message: msg });
    return errorResponse(req, 'GENERATE_SPEECH_ERROR', msg, status);
  }
});
