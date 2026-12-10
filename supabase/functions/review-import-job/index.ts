import { buildCorsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { logEvent } from '../_shared/logger.ts';
import { requireAuthenticatedUser } from '../_shared/supabase.ts';
import { z } from 'https://esm.sh/zod@3.24.2';

const ReqSchema = z.object({
  job_id: z.string().uuid(),
  action: z.enum(['inspect', 'reset_failed_to_pending', 'cancel']).default('inspect'),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: buildCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return errorResponse(req, 'METHOD_NOT_ALLOWED', 'Chỉ hỗ trợ POST.', 405);
  }

  try {
    const { userClient } = await requireAuthenticatedUser(req);
    const body = await req.json();
    const parsed = ReqSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(req, 'VALIDATION_ERROR', 'Tham số kiểm tra import job không hợp lệ.', 400);
    }

    const { job_id, action } = parsed.data;
    const { data: job, error: jobErr } = await userClient
      .from('import_jobs')
      .select('*')
      .eq('id', job_id)
      .single();

    if (jobErr || !job) {
      return errorResponse(req, 'NOT_FOUND', 'Không tìm thấy import job.', 404);
    }

    if (action === 'reset_failed_to_pending') {
      await userClient
        .from('import_job_items')
        .update({ status: 'pending', error_message: null })
        .eq('job_id', job_id)
        .in('status', ['failed', 'processing']);

      await userClient
        .from('import_jobs')
        .update({ status: 'queued', error_summary: null, retry_count: (job.retry_count ?? 0) + 1 })
        .eq('id', job_id);
    } else if (action === 'cancel') {
      await userClient
        .from('import_jobs')
        .update({ status: 'cancelled' })
        .eq('id', job_id);
    }

    const { data: items } = await userClient
      .from('import_job_items')
      .select('id, row_index, raw_word, status, retry_count, error_message, vocabulary_entry_id')
      .eq('job_id', job_id)
      .order('row_index', { ascending: true })
      .limit(2000);

    const summary = {
      total: items?.length ?? 0,
      pending: (items ?? []).filter((i) => i.status === 'pending').length,
      processing: (items ?? []).filter((i) => i.status === 'processing').length,
      completed: (items ?? []).filter((i) => i.status === 'completed').length,
      failed: (items ?? []).filter((i) => i.status === 'failed').length,
      skipped_duplicate: (items ?? []).filter((i) => i.status === 'skipped_duplicate').length,
    };

    return jsonResponse(req, {
      ok: true,
      job,
      summary,
      failed_items: (items ?? []).filter((i) => i.status === 'failed'),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = msg.startsWith('UNAUTHORIZED') ? 401 : 500;
    logEvent('review-import-job', 'error', 'unhandled_error', { message: msg });
    return errorResponse(req, 'REVIEW_IMPORT_JOB_ERROR', msg, status);
  }
});
