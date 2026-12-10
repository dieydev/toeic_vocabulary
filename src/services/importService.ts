import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { DocumentExtractionResult } from '@/lib/document-parser';
import type { ParsedImportRow } from '@/schemas/vocabulary';
import type { ImportJob, ImportJobItem } from '@/types/database';

export interface CreateImportPipelineParams {
  file: File;
  extraction: DocumentExtractionResult;
  rows: ParsedImportRow[];
  collectionTitle: string;
  collectionCategory: string;
  targetLevel: string;
  dailyNewWords: number;
  batchSize?: number;
}

export interface CreateImportPipelineResult {
  job_id: string;
  document_id: string;
  collection_id: string;
  pending_items: number;
  duplicate_items: number;
  total_batches: number;
}

export const importService = {
  async uploadAndCreateImportJob(
    userId: string,
    params: CreateImportPipelineParams,
  ): Promise<CreateImportPipelineResult> {
    if (!isSupabaseConfigured()) {
      throw new Error('Chưa cấu hình Supabase. Không thể upload tài liệu lên Storage.');
    }
    const supabase = getSupabaseClient();
    const safeName = params.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${userId}/${crypto.randomUUID()}_${safeName}`;

    const { error: uploadErr } = await supabase.storage
      .from('documents')
      .upload(storagePath, params.file, {
        contentType: params.file.type || 'application/octet-stream',
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(`Không thể upload file lên Supabase Storage: ${uploadErr.message}`);
    }

    const selectedRows = params.rows.filter((r) => r.selected);
    const { data, error: rpcErr } = await supabase.rpc('create_import_batch_transaction', {
      p_file_name: params.file.name,
      p_file_type: params.extraction.fileType,
      p_mime_type: params.extraction.mimeType,
      p_file_size_bytes: params.extraction.fileSizeBytes,
      p_storage_path: storagePath,
      p_is_scanned_pdf: params.extraction.isScannedPdf,
      p_ocr_used: params.extraction.ocrUsed,
      p_extracted_text_length: params.extraction.rawTextLength,
      p_collection_title: params.collectionTitle,
      p_collection_category: params.collectionCategory,
      p_target_level: params.targetLevel,
      p_daily_new_words: params.dailyNewWords,
      p_batch_size: params.batchSize ?? 15,
      p_items: selectedRows.map((r) => ({
        row_index: r.row_index,
        word: r.word,
        meaning_vi: r.meaning_vi ?? '',
        part_of_speech: r.part_of_speech ?? '',
        example_en: r.example_en ?? '',
      })),
    });

    if (rpcErr) {
      throw new Error(`Không thể khởi tạo job import: ${rpcErr.message}`);
    }

    return data as CreateImportPipelineResult;
  },

  async processNextBatch(
    jobId: string,
    batchSize = 15,
    retryFailedOnly = false,
  ): Promise<{
    ok: boolean;
    done: boolean;
    job_status: string;
    totals?: { completed: number; failed: number; duplicates: number; pending: number };
    error?: { code: string; message: string };
  }> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('process-import', {
      body: {
        job_id: jobId,
        batch_size: batchSize,
        retry_failed_only: retryFailedOnly,
      },
    });

    if (error) {
      throw new Error(error.message || 'Lỗi khi gọi Edge Function process-import.');
    }
    if (data && data.ok === false) {
      throw new Error(data.error?.message || 'Batch phân tích AI thất bại.');
    }
    return data;
  },

  async inspectOrResetJob(
    jobId: string,
    action: 'inspect' | 'reset_failed_to_pending' | 'cancel' = 'inspect',
  ): Promise<{
    job: ImportJob;
    summary: {
      total: number;
      pending: number;
      processing: number;
      completed: number;
      failed: number;
      skipped_duplicate: number;
    };
    failed_items: ImportJobItem[];
  }> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('review-import-job', {
      body: { job_id: jobId, action },
    });
    if (error) throw new Error(error.message);
    if (data && data.ok === false) throw new Error(data.error?.message || 'Không thể kiểm tra job.');
    return data;
  },

  async listImportJobs(): Promise<ImportJob[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('import_jobs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30);
    if (error) throw new Error(error.message);
    return (data ?? []) as ImportJob[];
  },

  async reanalyzeWord(word: string, rawMeaning?: string, rawPos?: string) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('analyze-vocabulary', {
      body: {
        words: [{ word, raw_meaning: rawMeaning, raw_pos: rawPos }],
        force_reanalyze: true,
      },
    });
    if (error) throw new Error(error.message);
    if (data && data.ok === false) throw new Error(data.error?.message || 'Không thể phân tích lại từ vựng.');
    return data;
  },
};
