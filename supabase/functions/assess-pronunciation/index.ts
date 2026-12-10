import { buildCorsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { logEvent } from '../_shared/logger.ts';
import { callOpenAiText } from '../_shared/openai.ts';
import { requireAuthenticatedUser } from '../_shared/supabase.ts';
import { estimateOpenAiCostUsd, recordAiUsage } from '../_shared/usage.ts';

function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const byte of bytes) {
    bin += String.fromCharCode(byte);
  }
  return btoa(bin);
}

function isValidRiffWave(bytes: Uint8Array): boolean {
  if (bytes.length < 44) return false;
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const wave = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  return riff === 'RIFF' && wave === 'WAVE';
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

    const contentType = req.headers.get('content-type') ?? '';
    let referenceText = '';
    let accent: 'en-US' | 'en-GB' = 'en-US';
    let vocabularyId: string | null = null;
    let durationMs = 1500;
    let audioBytes: Uint8Array;

    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const file = form.get('audio');
      referenceText = String(form.get('reference_text') ?? '').trim();
      const reqAccent = String(form.get('accent') ?? 'en-US');
      accent = reqAccent === 'en-GB' ? 'en-GB' : 'en-US';
      vocabularyId = form.get('vocabulary_id') ? String(form.get('vocabulary_id')) : null;
      durationMs = Math.max(300, Number(form.get('duration_ms') ?? 1500));

      if (!(file instanceof File)) {
        return errorResponse(req, 'VALIDATION_ERROR', 'Thiếu file âm thanh WAV trong form data.', 400);
      }
      audioBytes = new Uint8Array(await file.arrayBuffer());
    } else {
      const body = await req.json();
      referenceText = String(body?.reference_text ?? '').trim();
      accent = body?.accent === 'en-GB' ? 'en-GB' : 'en-US';
      vocabularyId = body?.vocabulary_id ? String(body.vocabulary_id) : null;
      durationMs = Math.max(300, Number(body?.duration_ms ?? 1500));

      if (typeof body?.audio_base64 === 'string' && body.audio_base64.length > 0) {
        const raw = atob(body.audio_base64);
        audioBytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i += 1) {
          audioBytes[i] = raw.charCodeAt(i);
        }
      } else {
        return errorResponse(req, 'VALIDATION_ERROR', 'Thiếu dữ liệu âm thanh WAV.', 400);
      }
    }

    if (!referenceText || referenceText.length > 500) {
      return errorResponse(req, 'VALIDATION_ERROR', 'Văn bản mẫu cần chấm phát âm không hợp lệ (1-500 ký tự).', 400);
    }

    if (!isValidRiffWave(audioBytes)) {
      return errorResponse(
        req,
        'UNSUPPORTED_AUDIO_FORMAT',
        'Định dạng audio không hợp lệ. Vui lòng gửi WAV PCM 16kHz 16-bit mono tương thích với Azure Speech.',
        400,
      );
    }

    // Store recording in private `user-recordings` bucket
    const recordingId = crypto.randomUUID();
    const storagePath = `${user.id}/${recordingId}.wav`;
    const { error: uploadErr } = await adminClient.storage
      .from('user-recordings')
      .upload(storagePath, audioBytes, {
        contentType: 'audio/wav',
        upsert: false,
      });

    if (uploadErr) {
      return errorResponse(req, 'STORAGE_UPLOAD_ERROR', `Không thể lưu file ghi âm: ${uploadErr.message}`, 500);
    }

    const { data: recRow, error: recErr } = await userClient
      .from('audio_recordings')
      .insert({
        id: recordingId,
        user_id: user.id,
        vocabulary_id: vocabularyId,
        storage_path: storagePath,
        mime_type: 'audio/wav',
        sample_rate: 16000,
        duration_ms: durationMs,
        file_size_bytes: audioBytes.byteLength,
      })
      .select('id')
      .single();

    if (recErr || !recRow) {
      return errorResponse(req, 'DB_ERROR', recErr?.message ?? 'Không thể lưu bản ghi âm.', 500);
    }

    // Check Azure Pronunciation Assessment Secrets
    const azureKey = Deno.env.get('AZURE_SPEECH_KEY');
    const azureRegion = Deno.env.get('AZURE_SPEECH_REGION');

    if (!azureKey || !azureRegion || azureKey === 'your-azure-speech-subscription-key') {
      await userClient.from('pronunciation_attempts').insert({
        user_id: user.id,
        vocabulary_id: vocabularyId,
        recording_id: recRow.id,
        reference_text: referenceText,
        accent,
        provider_status: 'unconfigured',
        ai_feedback_vi:
          'Dịch vụ Azure Pronunciation Assessment chưa được cấu hình. Không thể chấm điểm phát âm tự động (không giả lập điểm).',
      });

      await recordAiUsage(adminClient, {
        userId: user.id,
        feature: 'assess-pronunciation',
        provider: 'azure_pronunciation',
        modelOrVoice: accent,
        audioSeconds: Number((durationMs / 1000).toFixed(2)),
        status: 'unconfigured',
        latencyMs: Date.now() - startedAt,
        errorMessage: 'AZURE_SPEECH_KEY / AZURE_SPEECH_REGION chưa được cấu hình.',
      });

      return errorResponse(
        req,
        'AZURE_PRONUNCIATION_UNCONFIGURED',
        'Azure AI Speech chưa được cấu hình (AZURE_SPEECH_KEY, AZURE_SPEECH_REGION). Bản ghi âm của bạn đã được lưu an toàn nhưng hệ thống không giả lập điểm phát âm.',
        503,
        { recording_id: recRow.id },
      );
    }

    const pronAssessmentParams = {
      ReferenceText: referenceText,
      GradingSystem: 'HundredMark',
      Granularity: 'Phoneme',
      Dimension: 'Comprehensive',
      EnableMiscue: true,
      EnableProsodyAssessment: accent === 'en-US',
    };

    const sttUrl = `https://${azureRegion}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${accent}&format=detailed`;
    const azureRes = await fetch(sttUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(25_000),
      headers: {
        'Ocp-Apim-Subscription-Key': azureKey,
        'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
        'Accept': 'application/json',
        'Pronunciation-Assessment': encodeBase64Utf8(JSON.stringify(pronAssessmentParams)),
      },
      body: audioBytes,
    });

    if (!azureRes.ok) {
      const errDetail = await azureRes.text().catch(() => '');
      await userClient.from('pronunciation_attempts').insert({
        user_id: user.id,
        vocabulary_id: vocabularyId,
        recording_id: recRow.id,
        reference_text: referenceText,
        accent,
        provider_status: 'provider_error',
        ai_feedback_vi: `Azure Speech trả về lỗi HTTP ${azureRes.status}.`,
      });

      await recordAiUsage(adminClient, {
        userId: user.id,
        feature: 'assess-pronunciation',
        provider: 'azure_pronunciation',
        modelOrVoice: accent,
        audioSeconds: Number((durationMs / 1000).toFixed(2)),
        status: 'error',
        latencyMs: Date.now() - startedAt,
        errorMessage: `HTTP ${azureRes.status}: ${errDetail.slice(0, 300)}`,
      });

      return errorResponse(
        req,
        'AZURE_PRONUNCIATION_ERROR',
        `Azure Pronunciation Assessment trả lỗi HTTP ${azureRes.status}. Vui lòng thử thu âm lại.`,
        502,
        { recording_id: recRow.id },
      );
    }

    const azureJson = await azureRes.json();
    const nBest = Array.isArray(azureJson?.NBest) ? azureJson.NBest[0] : null;
    const pa = nBest?.PronunciationAssessment ?? null;

    if (!nBest || !pa) {
      await userClient.from('pronunciation_attempts').insert({
        user_id: user.id,
        vocabulary_id: vocabularyId,
        recording_id: recRow.id,
        reference_text: referenceText,
        recognized_text: azureJson?.DisplayText ?? null,
        accent,
        provider_status: 'provider_error',
        raw_provider_payload: azureJson,
        ai_feedback_vi: 'Azure không nhận diện được giọng nói rõ ràng trong đoạn thu âm. Hãy nói gần micro và rõ hơn.',
      });

      return errorResponse(
        req,
        'SPEECH_NOT_RECOGNIZED',
        'Azure Speech không nhận diện được giọng nói rõ ràng. Vui lòng thu âm lại.',
        422,
        { recording_id: recRow.id, recognition_status: azureJson?.RecognitionStatus ?? 'Unknown' },
      );
    }

    // Read ONLY real metrics returned by Azure (leave unsupported/omitted metrics as null)
    const accuracyScore = typeof pa.AccuracyScore === 'number' ? pa.AccuracyScore : null;
    const fluencyScore = typeof pa.FluencyScore === 'number' ? pa.FluencyScore : null;
    const completenessScore = typeof pa.CompletenessScore === 'number' ? pa.CompletenessScore : null;
    const prosodyScore = typeof pa.ProsodyScore === 'number' ? pa.ProsodyScore : null;
    const overallScore = typeof pa.PronScore === 'number' ? pa.PronScore : accuracyScore;

    const wordsRaw = Array.isArray(nBest.Words) ? nBest.Words : [];
    const wordAssessment = wordsRaw.map((w: Record<string, unknown>) => {
      const wPa = (w.PronunciationAssessment ?? {}) as Record<string, unknown>;
      return {
        word: w.Word,
        accuracy_score: typeof wPa.AccuracyScore === 'number' ? wPa.AccuracyScore : null,
        error_type: wPa.ErrorType ?? 'None',
        phonemes: Array.isArray(w.Phonemes)
          ? w.Phonemes.map((p: Record<string, unknown>) => {
              const pPa = (p.PronunciationAssessment ?? {}) as Record<string, unknown>;
              return {
                phoneme: p.Phoneme,
                accuracy_score: typeof pPa.AccuracyScore === 'number' ? pPa.AccuracyScore : null,
              };
            })
          : [],
      };
    });

    const phonemeAssessment = wordAssessment.flatMap((w: { word: unknown; phonemes: Array<{ phoneme: unknown; accuracy_score: number | null }> }) =>
      w.phonemes.map((p) => ({
        word: w.word,
        phoneme: p.phoneme,
        accuracy_score: p.accuracy_score,
      })),
    );

    // Optional AI Vietnamese coaching based on real phoneme errors
    let aiFeedbackVi = '';
    const openAiKey = Deno.env.get('OPENAI_API_KEY');
    if (openAiKey && openAiKey !== 'your-openai-api-key') {
      try {
        const coach = await callOpenAiText({
          messages: [
            {
              role: 'system',
              content:
                'Bạn là huấn luyện viên phát âm tiếng Anh TOEIC. Dựa trên điểm và lỗi âm vị thực tế từ Azure Speech, hãy giải thích ngắn gọn bằng tiếng Việt những âm phát sai và cách đặt lưỡi/môi để sửa.',
            },
            {
              role: 'user',
              content: JSON.stringify({
                reference_text: referenceText,
                recognized_text: nBest.Display ?? azureJson.DisplayText,
                overall_score: overallScore,
                accuracy_score: accuracyScore,
                fluency_score: fluencyScore,
                completeness_score: completenessScore,
                prosody_score: prosodyScore,
                word_assessment: wordAssessment,
              }),
            },
          ],
          maxTokens: 450,
          timeoutMs: 12_000,
        });
        aiFeedbackVi = coach.data;
        await recordAiUsage(adminClient, {
          userId: user.id,
          feature: 'pronunciation-coaching',
          provider: 'openai',
          modelOrVoice: coach.model,
          promptTokens: coach.promptTokens,
          completionTokens: coach.completionTokens,
          estimatedCostUsd: estimateOpenAiCostUsd(coach.model, coach.promptTokens, coach.completionTokens),
          status: 'success',
          latencyMs: Date.now() - startedAt,
        });
      } catch {
        aiFeedbackVi = 'Đã chấm điểm thành công từ Azure Speech. Xem chi tiết từng âm vị để luyện sửa các âm dưới 70 điểm.';
      }
    } else {
      aiFeedbackVi = 'Đã chấm điểm thực tế từ Azure Speech. Các âm vị dưới 70 điểm được đánh dấu để bạn luyện lại.';
    }

    const { data: savedAttempt, error: attemptErr } = await userClient
      .from('pronunciation_attempts')
      .insert({
        user_id: user.id,
        vocabulary_id: vocabularyId,
        recording_id: recRow.id,
        reference_text: referenceText,
        recognized_text: nBest.Display ?? azureJson.DisplayText ?? null,
        accent,
        overall_score: overallScore,
        accuracy_score: accuracyScore,
        fluency_score: fluencyScore,
        completeness_score: completenessScore,
        prosody_score: prosodyScore,
        word_assessment: wordAssessment,
        phoneme_assessment: phonemeAssessment,
        ai_feedback_vi: aiFeedbackVi,
        provider_status: 'success',
        raw_provider_payload: azureJson,
      })
      .select('*')
      .single();

    if (attemptErr) {
      return errorResponse(req, 'DB_ERROR', attemptErr.message, 500);
    }

    if (vocabularyId && overallScore !== null) {
      await userClient
        .from('user_word_progress')
        .upsert(
          {
            user_id: user.id,
            vocabulary_id: vocabularyId,
            last_pronunciation_score: overallScore,
            last_studied_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,vocabulary_id' },
        );
    }

    // Update study session counter
    const today = new Date().toISOString().slice(0, 10);
    const { data: existingSession } = await userClient
      .from('study_sessions')
      .select('id, pronunciations_practiced')
      .eq('user_id', user.id)
      .eq('study_date', today)
      .maybeSingle();

    if (existingSession) {
      await userClient
        .from('study_sessions')
        .update({ pronunciations_practiced: (existingSession.pronunciations_practiced ?? 0) + 1 })
        .eq('id', existingSession.id);
    } else {
      await userClient.from('study_sessions').insert({
        user_id: user.id,
        study_date: today,
        pronunciations_practiced: 1,
      });
    }

    await recordAiUsage(adminClient, {
      userId: user.id,
      feature: 'assess-pronunciation',
      provider: 'azure_pronunciation',
      modelOrVoice: accent,
      audioSeconds: Number((durationMs / 1000).toFixed(2)),
      estimatedCostUsd: Number(((durationMs / 3600000) * 1.32).toFixed(6)),
      status: 'success',
      latencyMs: Date.now() - startedAt,
    });

    const { data: signed } = await adminClient.storage
      .from('user-recordings')
      .createSignedUrl(storagePath, 3600);

    return jsonResponse(req, {
      ok: true,
      attempt: savedAttempt,
      recording_url: signed?.signedUrl ?? null,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = msg.startsWith('UNAUTHORIZED') ? 401 : 500;
    logEvent('assess-pronunciation', 'error', 'unhandled_error', { message: msg });
    return errorResponse(req, 'ASSESS_PRONUNCIATION_ERROR', msg, status);
  }
});
