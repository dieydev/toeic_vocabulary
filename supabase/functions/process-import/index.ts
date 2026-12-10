import { buildCorsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { logEvent } from '../_shared/logger.ts';
import { callOpenAiJson } from '../_shared/openai.ts';
import { AiVocabularyAnalysisSchema, ProcessImportRequestSchema } from '../_shared/schemas.ts';
import { requireAuthenticatedUser } from '../_shared/supabase.ts';
import { estimateOpenAiCostUsd, recordAiUsage } from '../_shared/usage.ts';
import { z } from 'https://esm.sh/zod@3.24.2';

const BatchAnalysisSchema = z.object({
  entries: z.array(AiVocabularyAnalysisSchema),
});

const BATCH_JSON_SCHEMA = {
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
    const parsedReq = ProcessImportRequestSchema.safeParse(body);
    if (!parsedReq.success) {
      return errorResponse(req, 'VALIDATION_ERROR', 'Tham số xử lý import không hợp lệ.', 400, parsedReq.error.flatten());
    }

    const { job_id, batch_size, retry_failed_only } = parsedReq.data;

    // Verify ownership via RLS-enforced userClient
    const { data: job, error: jobErr } = await userClient
      .from('import_jobs')
      .select('*')
      .eq('id', job_id)
      .single();

    if (jobErr || !job) {
      return errorResponse(req, 'NOT_FOUND', 'Không tìm thấy tác vụ import hoặc bạn không có quyền truy cập.', 404);
    }

    const targetStatuses = retry_failed_only ? ['failed'] : ['pending'];
    const { data: batchItems, error: itemsErr } = await userClient
      .from('import_job_items')
      .select('*')
      .eq('job_id', job_id)
      .in('status', targetStatuses)
      .order('row_index', { ascending: true })
      .limit(batch_size);

    if (itemsErr) {
      return errorResponse(req, 'DB_ERROR', itemsErr.message, 500);
    }

    if (!batchItems || batchItems.length === 0) {
      const { data: counts } = await userClient
        .from('import_job_items')
        .select('status')
        .eq('job_id', job_id);

      const summary = {
        completed: (counts ?? []).filter((c) => c.status === 'completed').length,
        failed: (counts ?? []).filter((c) => c.status === 'failed').length,
        skipped_duplicate: (counts ?? []).filter((c) => c.status === 'skipped_duplicate').length,
        pending: (counts ?? []).filter((c) => c.status === 'pending').length,
      };

      const finalStatus =
        summary.pending > 0
          ? 'analyzing'
          : summary.failed > 0
          ? 'partial_failed'
          : 'completed';

      await userClient
        .from('import_jobs')
        .update({
          status: finalStatus,
          processed_items: summary.completed + summary.failed + summary.skipped_duplicate,
          succeeded_items: summary.completed,
          failed_items: summary.failed,
          duplicate_items: summary.skipped_duplicate,
          completed_at: finalStatus === 'completed' ? new Date().toISOString() : null,
        })
        .eq('id', job_id);

      return jsonResponse(req, { ok: true, done: summary.pending === 0, job_status: finalStatus, summary });
    }

    const dailyNewWords = Number((job.metadata as Record<string, unknown>)?.daily_new_words ?? 20);

    await userClient
      .from('import_jobs')
      .update({
        status: 'analyzing',
        started_at: job.started_at ?? new Date().toISOString(),
        current_batch: (job.current_batch ?? 0) + 1,
      })
      .eq('id', job_id);

    const itemIds = batchItems.map((i) => i.id);
    await userClient
      .from('import_job_items')
      .update({ status: 'processing' })
      .in('id', itemIds);

    const requestList = batchItems.map((item) => ({
      word: item.raw_word,
      raw_meaning: item.raw_meaning ?? '',
      raw_pos: item.raw_pos ?? '',
      raw_example: item.raw_example ?? '',
    }));

    let aiResult: z.infer<typeof BatchAnalysisSchema>;
    try {
      const aiCall = await callOpenAiJson<{ entries: unknown[] }>({
        schemaName: 'toeic_import_batch',
        jsonSchema: BATCH_JSON_SCHEMA,
        systemPrompt:
          'Bạn là chuyên gia từ vựng TOEIC. Phân tích CHÍNH XÁC các từ có trong danh sách đầu vào. TUYỆT ĐỐI KHÔNG tự tạo thêm từ mới không có trong danh sách. Nếu người dùng đã cung cấp raw_meaning hoặc raw_example trong tài liệu, hãy tham khảo và chuẩn hóa theo ngữ cảnh TOEIC.',
        userPrompt: `Phân tích batch gồm ${requestList.length} từ:\n${JSON.stringify(requestList)}`,
        timeoutMs: 30_000,
      });

      const validated = BatchAnalysisSchema.safeParse(aiCall.data);
      if (!validated.success) {
        throw new Error('AI_SCHEMA_VALIDATION_FAILED: ' + JSON.stringify(validated.error.issues.slice(0, 3)));
      }
      aiResult = validated.data;

      await recordAiUsage(adminClient, {
        userId: user.id,
        feature: 'process-import',
        provider: 'openai',
        modelOrVoice: aiCall.model,
        promptTokens: aiCall.promptTokens,
        completionTokens: aiCall.completionTokens,
        totalTokens: aiCall.totalTokens,
        estimatedCostUsd: estimateOpenAiCostUsd(aiCall.model, aiCall.promptTokens, aiCall.completionTokens),
        status: 'success',
        latencyMs: Date.now() - startedAt,
        metadata: { job_id, batch_count: batchItems.length },
      });
    } catch (aiErr) {
      const errMsg = aiErr instanceof Error ? aiErr.message : String(aiErr);
      for (const item of batchItems) {
        await userClient
          .from('import_job_items')
          .update({
            status: 'failed',
            retry_count: (item.retry_count ?? 0) + 1,
            error_message: errMsg.slice(0, 500),
          })
          .eq('id', item.id);
      }

      await userClient
        .from('import_jobs')
        .update({
          status: 'partial_failed',
          error_summary: errMsg.slice(0, 500),
        })
        .eq('id', job_id);

      const status = errMsg.startsWith('PROVIDER_UNCONFIGURED') ? 503 : 502;
      return errorResponse(req, 'IMPORT_BATCH_AI_ERROR', errMsg, status, { job_id, failed_item_ids: itemIds });
    }

    await userClient.from('import_jobs').update({ status: 'verifying' }).eq('id', job_id);

    const entryMap = new Map(
      aiResult.entries.map((entry) => [entry.word.trim().toLowerCase().replace(/\s+/g, ' '), entry]),
    );

    let batchSucceeded = 0;
    let batchFailed = 0;

    for (const item of batchItems) {
      const analyzed = entryMap.get(item.normalized_word);
      if (!analyzed) {
        batchFailed += 1;
        await userClient
          .from('import_job_items')
          .update({
            status: 'failed',
            retry_count: (item.retry_count ?? 0) + 1,
            error_message: 'AI không trả về dữ liệu khớp với từ trong tài liệu.',
          })
          .eq('id', item.id);
        continue;
      }

      const { data: savedVocab, error: vocabErr } = await userClient
        .from('vocabulary_entries')
        .upsert(
          {
            owner_id: user.id,
            is_system: false,
            word: analyzed.word.trim(),
            normalized_word: item.normalized_word,
            ipa_us: analyzed.ipa_us,
            ipa_uk: analyzed.ipa_uk,
            pronunciation_variants: analyzed.pronunciation_variants,
            part_of_speech: analyzed.part_of_speech,
            meaning_vi: analyzed.meaning_vi,
            definition_en: analyzed.definition_en,
            usage_notes: analyzed.usage_notes,
            grammar_structures: analyzed.grammar_structures,
            collocations: analyzed.collocations,
            synonyms: analyzed.synonyms,
            antonyms: analyzed.antonyms,
            word_family: analyzed.word_family,
            toeic_topic: analyzed.toeic_topic,
            difficulty_level: analyzed.difficulty_level,
            toeic_score_band: analyzed.toeic_score_band,
            common_mistakes: analyzed.common_mistakes,
            ai_analysis_json: analyzed,
            ai_cached: true,
            analyzed_at: new Date().toISOString(),
          },
          { onConflict: 'owner_id,normalized_word' },
        )
        .select('id')
        .single();

      if (vocabErr || !savedVocab) {
        batchFailed += 1;
        await userClient
          .from('import_job_items')
          .update({
            status: 'failed',
            retry_count: (item.retry_count ?? 0) + 1,
            error_message: vocabErr?.message ?? 'Lỗi lưu từ vựng.',
          })
          .eq('id', item.id);
        continue;
      }

      await userClient.from('word_meanings').delete().eq('vocabulary_id', savedVocab.id).eq('owner_id', user.id);
      await userClient.from('word_meanings').insert(
        analyzed.meanings.map((m, idx) => ({
          vocabulary_id: savedVocab.id,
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

      await userClient.from('word_examples').delete().eq('vocabulary_id', savedVocab.id).eq('owner_id', user.id);
      await userClient.from('word_examples').insert(
        analyzed.examples.map((ex) => ({
          vocabulary_id: savedVocab.id,
          owner_id: user.id,
          example_en: ex.example_en,
          translation_vi: ex.translation_vi,
          toeic_part: ex.toeic_part,
          context_tag: ex.context_tag,
          is_ai_generated: true,
        })),
      );

      if (job.collection_id) {
        await userClient.from('collection_words').upsert(
          {
            collection_id: job.collection_id,
            vocabulary_id: savedVocab.id,
            position: item.row_index,
            scheduled_day_number: Math.floor((item.row_index - 1) / Math.max(1, dailyNewWords)) + 1,
          },
          { onConflict: 'collection_id,vocabulary_id' },
        );
      }

      await userClient
        .from('import_job_items')
        .update({
          status: 'completed',
          vocabulary_entry_id: savedVocab.id,
          error_message: null,
          processed_at: new Date().toISOString(),
        })
        .eq('id', item.id);

      batchSucceeded += 1;
    }

    // Recompute exact checkpoint counters from DB items
    const { data: allItems } = await userClient
      .from('import_job_items')
      .select('status, row_index')
      .eq('job_id', job_id);

    const completedCount = (allItems ?? []).filter((i) => i.status === 'completed').length;
    const failedCount = (allItems ?? []).filter((i) => i.status === 'failed').length;
    const duplicateCount = (allItems ?? []).filter((i) => i.status === 'skipped_duplicate').length;
    const pendingCount = (allItems ?? []).filter((i) => i.status === 'pending' || i.status === 'processing').length;

    const jobStatus =
      pendingCount > 0
        ? 'analyzing'
        : failedCount > 0
        ? 'partial_failed'
        : 'completed';

    await userClient
      .from('import_jobs')
      .update({
        status: jobStatus,
        processed_items: completedCount + failedCount + duplicateCount,
        succeeded_items: completedCount,
        failed_items: failedCount,
        duplicate_items: duplicateCount,
        checkpoint_cursor: Math.max(0, ...batchItems.map((i) => i.row_index)),
        completed_at: jobStatus === 'completed' ? new Date().toISOString() : null,
      })
      .eq('id', job_id);

    if (jobStatus === 'completed') {
      await userClient.from('notifications').insert({
        user_id: user.id,
        title: 'Hoàn tất phân tích bộ từ vựng TOEIC',
        body: `Đã phân tích xong ${completedCount} từ mới (bỏ qua ${duplicateCount} từ trùng). Bạn có thể bắt đầu học ngay.`,
        category: 'import',
        action_url: job.collection_id ? `/collections?id=${job.collection_id}` : '/collections',
      });
    }

    return jsonResponse(req, {
      ok: true,
      done: pendingCount === 0,
      job_status: jobStatus,
      batch_succeeded: batchSucceeded,
      batch_failed: batchFailed,
      totals: {
        completed: completedCount,
        failed: failedCount,
        duplicates: duplicateCount,
        pending: pendingCount,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = msg.startsWith('UNAUTHORIZED') ? 401 : 500;
    logEvent('process-import', 'error', 'unhandled_error', { message: msg });
    return errorResponse(req, 'PROCESS_IMPORT_ERROR', msg, status);
  }
});
