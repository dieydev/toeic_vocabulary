import { buildCorsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { logEvent } from '../_shared/logger.ts';
import { callOpenAiJson } from '../_shared/openai.ts';
import { AiVocabularyAnalysisSchema, AnalyzeBatchRequestSchema } from '../_shared/schemas.ts';
import { requireAuthenticatedUser } from '../_shared/supabase.ts';
import { estimateOpenAiCostUsd, recordAiUsage } from '../_shared/usage.ts';
import { z } from 'https://esm.sh/zod@3.24.2';

export const VOCAB_BATCH_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['entries'],
  properties: {
    entries: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'word',
          'ipa_us',
          'ipa_uk',
          'pronunciation_variants',
          'part_of_speech',
          'meaning_vi',
          'definition_en',
          'usage_notes',
          'grammar_structures',
          'collocations',
          'synonyms',
          'antonyms',
          'word_family',
          'toeic_topic',
          'difficulty_level',
          'toeic_score_band',
          'common_mistakes',
          'meanings',
          'examples',
        ],
        properties: {
          word: { type: 'string' },
          ipa_us: { type: 'string' },
          ipa_uk: { type: 'string' },
          pronunciation_variants: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['pos', 'ipa_us', 'ipa_uk', 'note'],
              properties: {
                pos: { type: 'string' },
                ipa_us: { type: 'string' },
                ipa_uk: { type: 'string' },
                note: { type: 'string' },
              },
            },
          },
          part_of_speech: { type: 'string' },
          meaning_vi: { type: 'string' },
          definition_en: { type: 'string' },
          usage_notes: { type: 'string' },
          grammar_structures: { type: 'array', items: { type: 'string' } },
          collocations: { type: 'array', items: { type: 'string' } },
          synonyms: { type: 'array', items: { type: 'string' } },
          antonyms: { type: 'array', items: { type: 'string' } },
          word_family: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['word', 'part_of_speech', 'meaning_vi'],
              properties: {
                word: { type: 'string' },
                part_of_speech: { type: 'string' },
                meaning_vi: { type: 'string' },
              },
            },
          },
          toeic_topic: { type: 'string' },
          difficulty_level: { type: 'string', enum: ['beginner', 'intermediate', 'upper_intermediate', 'advanced'] },
          toeic_score_band: { type: 'integer' },
          common_mistakes: { type: 'string' },
          meanings: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['part_of_speech', 'ipa', 'meaning_vi', 'definition_en', 'usage_context', 'grammar_pattern'],
              properties: {
                part_of_speech: { type: 'string' },
                ipa: { type: 'string' },
                meaning_vi: { type: 'string' },
                definition_en: { type: 'string' },
                usage_context: { type: 'string' },
                grammar_pattern: { type: 'string' },
              },
            },
          },
          examples: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['example_en', 'translation_vi', 'toeic_part', 'context_tag'],
              properties: {
                example_en: { type: 'string' },
                translation_vi: { type: 'string' },
                toeic_part: { type: 'string', enum: ['Part 1', 'Part 2', 'Part 3', 'Part 4', 'Part 5', 'Part 6', 'Part 7'] },
                context_tag: { type: 'string' },
              },
            },
          },
        },
      },
    },
  },
};

const BatchSchema = z.object({
  entries: z.array(AiVocabularyAnalysisSchema),
});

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
    const parsedReq = AnalyzeBatchRequestSchema.safeParse(body);
    if (!parsedReq.success) {
      return errorResponse(req, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', 400, parsedReq.error.flatten());
    }

    const inputWords = parsedReq.data.words;
    const normalizedInputMap = new Map(
      inputWords.map((w) => [w.word.trim().toLowerCase().replace(/\s+/g, ' '), w]),
    );

    const results: unknown[] = [];
    const wordsToAnalyze: typeof inputWords = [];

    if (!parsedReq.data.force_reanalyze) {
      const { data: existingRows } = await userClient
        .from('vocabulary_entries')
        .select('*')
        .eq('owner_id', user.id)
        .in('normalized_word', [...normalizedInputMap.keys()]);

      const cachedMap = new Map(
        (existingRows ?? [])
          .filter((r) => r.ai_cached && r.ai_analysis_json)
          .map((r) => [r.normalized_word, r]),
      );

      for (const [norm, item] of normalizedInputMap.entries()) {
        const cached = cachedMap.get(norm);
        if (cached) {
          results.push({ cached: true, entry: cached });
        } else {
          wordsToAnalyze.push(item);
        }
      }
    } else {
      wordsToAnalyze.push(...inputWords);
    }

    if (wordsToAnalyze.length === 0) {
      return jsonResponse(req, { ok: true, results, from_cache_only: true });
    }

    const aiRes = await callOpenAiJson<{ entries: unknown[] }>({
      schemaName: 'toeic_vocabulary_analysis_batch',
      jsonSchema: VOCAB_BATCH_JSON_SCHEMA,
      systemPrompt:
        'Bạn là chuyên gia từ vựng TOEIC và giảng viên ngôn ngữ học. Phân tích CHÍNH XÁC danh sách từ được cung cấp bằng tiếng Việt rõ ràng, học thuật nhưng dễ hiểu. TUYỆT ĐỐI KHÔNG tự ý thêm từ ngoài danh sách được cung cấp. Nếu một từ có nhiều nghĩa, nhiều loại từ hoặc cách phát âm khác nhau theo loại từ (ví dụ record noun vs verb), hãy liệt kê đầy đủ trong meanings và pronunciation_variants.',
      userPrompt: `Phân tích các từ vựng TOEIC sau (chỉ trả về đúng các từ trong danh sách này):\n${JSON.stringify(wordsToAnalyze)}`,
      timeoutMs: 28_000,
    });

    const validated = BatchSchema.safeParse(aiRes.data);
    if (!validated.success) {
      await recordAiUsage(adminClient, {
        userId: user.id,
        feature: 'analyze-vocabulary',
        provider: 'openai',
        modelOrVoice: aiRes.model,
        promptTokens: aiRes.promptTokens,
        completionTokens: aiRes.completionTokens,
        estimatedCostUsd: estimateOpenAiCostUsd(aiRes.model, aiRes.promptTokens, aiRes.completionTokens),
        status: 'error',
        latencyMs: Date.now() - startedAt,
        errorMessage: 'AI_SCHEMA_VALIDATION_FAILED',
      });
      return errorResponse(req, 'AI_SCHEMA_INVALID', 'Dữ liệu AI trả về không đạt chuẩn schema.', 502, validated.error.flatten());
    }

    // Strict guard: reject any hallucinated words not requested by the user
    const allowedSet = new Set(wordsToAnalyze.map((w) => w.word.trim().toLowerCase().replace(/\s+/g, ' ')));
    const filteredEntries = validated.data.entries.filter((entry) =>
      allowedSet.has(entry.word.trim().toLowerCase().replace(/\s+/g, ' ')),
    );

    for (const entry of filteredEntries) {
      const normalized = entry.word.trim().toLowerCase().replace(/\s+/g, ' ');
      const { data: savedEntry, error: upsertError } = await userClient
        .from('vocabulary_entries')
        .upsert(
          {
            owner_id: user.id,
            is_system: false,
            word: entry.word.trim(),
            normalized_word: normalized,
            ipa_us: entry.ipa_us,
            ipa_uk: entry.ipa_uk,
            pronunciation_variants: entry.pronunciation_variants,
            part_of_speech: entry.part_of_speech,
            meaning_vi: entry.meaning_vi,
            definition_en: entry.definition_en,
            usage_notes: entry.usage_notes,
            grammar_structures: entry.grammar_structures,
            collocations: entry.collocations,
            synonyms: entry.synonyms,
            antonyms: entry.antonyms,
            word_family: entry.word_family,
            toeic_topic: entry.toeic_topic,
            difficulty_level: entry.difficulty_level,
            toeic_score_band: entry.toeic_score_band,
            common_mistakes: entry.common_mistakes,
            ai_analysis_json: entry,
            ai_cached: true,
            analyzed_at: new Date().toISOString(),
          },
          { onConflict: 'owner_id,normalized_word' },
        )
        .select('*')
        .single();

      if (upsertError || !savedEntry) {
        logEvent('analyze-vocabulary', 'error', 'upsert_failed', { word: entry.word, error: upsertError?.message });
        continue;
      }

      await userClient.from('word_meanings').delete().eq('vocabulary_id', savedEntry.id).eq('owner_id', user.id);
      await userClient.from('word_meanings').insert(
        entry.meanings.map((m, idx) => ({
          vocabulary_id: savedEntry.id,
          owner_id: user.id,
          part_of_speech: m.part_of_speech,
          ipa: m.ipa,
          meaning_vi: m.meaning_vi,
          definition_en: m.definition_en,
          usage_context: m.usage_context,
          grammar_pattern: m.grammar_pattern,
          is_primary: idx === 0,
          display_order: idx,
        })),
      );

      await userClient.from('word_examples').delete().eq('vocabulary_id', savedEntry.id).eq('owner_id', user.id);
      await userClient.from('word_examples').insert(
        entry.examples.map((ex) => ({
          vocabulary_id: savedEntry.id,
          owner_id: user.id,
          example_en: ex.example_en,
          translation_vi: ex.translation_vi,
          toeic_part: ex.toeic_part,
          context_tag: ex.context_tag,
          is_ai_generated: true,
        })),
      );

      results.push({ cached: false, entry: savedEntry });
    }

    await recordAiUsage(adminClient, {
      userId: user.id,
      feature: 'analyze-vocabulary',
      provider: 'openai',
      modelOrVoice: aiRes.model,
      promptTokens: aiRes.promptTokens,
      completionTokens: aiRes.completionTokens,
      totalTokens: aiRes.totalTokens,
      estimatedCostUsd: estimateOpenAiCostUsd(aiRes.model, aiRes.promptTokens, aiRes.completionTokens),
      status: 'success',
      latencyMs: Date.now() - startedAt,
      metadata: { requested: wordsToAnalyze.length, saved: filteredEntries.length },
    });

    return jsonResponse(req, { ok: true, results, from_cache_only: false });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = msg.startsWith('UNAUTHORIZED') ? 401 : msg.startsWith('PROVIDER_UNCONFIGURED') ? 503 : 500;
    logEvent('analyze-vocabulary', 'error', 'unhandled_error', { message: msg });
    return errorResponse(req, 'ANALYZE_VOCAB_ERROR', msg, status);
  }
});
