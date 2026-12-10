import { buildCorsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { logEvent } from '../_shared/logger.ts';
import { callOpenAiJson } from '../_shared/openai.ts';
import { requireAuthenticatedUser } from '../_shared/supabase.ts';
import { estimateOpenAiCostUsd, recordAiUsage } from '../_shared/usage.ts';
import { z } from 'https://esm.sh/zod@3.24.2';

const ReqSchema = z.object({
  vocabulary_id: z.string().uuid(),
  count: z.number().int().min(1).max(6).default(3),
  toeic_part: z.enum(['Part 1', 'Part 2', 'Part 3', 'Part 4', 'Part 5', 'Part 6', 'Part 7']).optional(),
});

const ExamplesSchema = z.object({
  examples: z.array(
    z.object({
      example_en: z.string().min(5),
      translation_vi: z.string().min(5),
      toeic_part: z.enum(['Part 1', 'Part 2', 'Part 3', 'Part 4', 'Part 5', 'Part 6', 'Part 7']),
      context_tag: z.string().min(1),
    }),
  ),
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
    const parsed = ReqSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(req, 'VALIDATION_ERROR', 'Tham số tạo ví dụ không hợp lệ.', 400, parsed.error.flatten());
    }

    const { data: vocab, error: vocabErr } = await userClient
      .from('vocabulary_entries')
      .select('id, word, part_of_speech, meaning_vi, toeic_topic, owner_id, is_system')
      .eq('id', parsed.data.vocabulary_id)
      .single();

    if (vocabErr || !vocab) {
      return errorResponse(req, 'NOT_FOUND', 'Không tìm thấy từ vựng.', 404);
    }

    const aiRes = await callOpenAiJson<z.infer<typeof ExamplesSchema>>({
      schemaName: 'toeic_examples_generation',
      jsonSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['examples'],
        properties: {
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
      systemPrompt: 'Tạo câu ví dụ chuẩn văn phong TOEIC thực tế kèm bản dịch tiếng Việt chính xác.',
      userPrompt: `Tạo ${parsed.data.count} câu ví dụ TOEIC cho từ "${vocab.word}" (${vocab.part_of_speech} - ${vocab.meaning_vi}, chủ đề ${vocab.toeic_topic})${parsed.data.toeic_part ? ` ưu tiên ${parsed.data.toeic_part}` : ''}.`,
    });

    const validated = ExamplesSchema.safeParse(aiRes.data);
    if (!validated.success) {
      return errorResponse(req, 'AI_SCHEMA_INVALID', 'Ví dụ AI tạo ra không khớp schema.', 502);
    }

    const insertedRows = validated.data.examples.map((ex) => ({
      vocabulary_id: vocab.id,
      owner_id: vocab.owner_id === user.id ? user.id : user.id,
      example_en: ex.example_en,
      translation_vi: ex.translation_vi,
      toeic_part: ex.toeic_part,
      context_tag: ex.context_tag,
      is_ai_generated: true,
    }));

    const { data: savedExamples, error: insertErr } = await userClient
      .from('word_examples')
      .insert(insertedRows)
      .select('*');

    if (insertErr) {
      return errorResponse(req, 'DB_ERROR', insertErr.message, 500);
    }

    await recordAiUsage(adminClient, {
      userId: user.id,
      feature: 'generate-examples',
      provider: 'openai',
      modelOrVoice: aiRes.model,
      promptTokens: aiRes.promptTokens,
      completionTokens: aiRes.completionTokens,
      totalTokens: aiRes.totalTokens,
      estimatedCostUsd: estimateOpenAiCostUsd(aiRes.model, aiRes.promptTokens, aiRes.completionTokens),
      status: 'success',
      latencyMs: Date.now() - startedAt,
    });

    return jsonResponse(req, { ok: true, examples: savedExamples ?? [] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = msg.startsWith('UNAUTHORIZED') ? 401 : msg.startsWith('PROVIDER_UNCONFIGURED') ? 503 : 500;
    logEvent('generate-examples', 'error', 'unhandled_error', { message: msg });
    return errorResponse(req, 'GENERATE_EXAMPLES_ERROR', msg, status);
  }
});
