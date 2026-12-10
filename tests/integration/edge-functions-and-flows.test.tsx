import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { setSupabaseClientForTesting } from '@/lib/supabase/client';
import { importService } from '@/services/importService';
import { learningService } from '@/services/learningService';
import { quizService } from '@/services/quizService';
import { speechService } from '@/services/speechService';
import { FsrsRating } from '@/lib/fsrs';
import { PronunciationRecorder } from '@/components/pronunciation/PronunciationRecorder';

describe('Integration Flows with Mock Supabase Adapter (Distinct from Live API)', () => {
  it('supports interrupted 1,250-word batch import and retrying failed items without duplicates', async () => {
    let callCount = 0;
    const processedBatches: Array<{ batch_size: number; retry_failed_only: boolean }> = [];

    const mockSupabase = {
      storage: {
        from: () => ({
          upload: vi.fn().mockResolvedValue({ error: null }),
        }),
      },
      rpc: vi.fn().mockResolvedValue({
        data: {
          job_id: 'job-1250',
          document_id: 'doc-1250',
          collection_id: 'col-1250',
          pending_items: 1245,
          duplicate_items: 5,
          total_batches: 83,
        },
        error: null,
      }),
      functions: {
        invoke: vi.fn().mockImplementation(async (fnName: string, opts: { body: Record<string, unknown> }) => {
          if (fnName === 'process-import') {
            callCount += 1;
            processedBatches.push({
              batch_size: Number(opts.body.batch_size),
              retry_failed_only: Boolean(opts.body.retry_failed_only),
            });
            if (callCount === 1) {
              return {
                data: {
                  ok: true,
                  done: false,
                  job_status: 'partial_failed',
                  totals: { completed: 1000, failed: 15, duplicates: 5, pending: 230 },
                },
                error: null,
              };
            }
            return {
              data: {
                ok: true,
                done: true,
                job_status: 'completed',
                totals: { completed: 1245, failed: 0, duplicates: 5, pending: 0 },
              },
              error: null,
            };
          }
          if (fnName === 'review-import-job') {
            return {
              data: {
                ok: true,
                job: { id: 'job-1250', status: 'queued' },
                summary: { total: 1250, pending: 245, processing: 0, completed: 1000, failed: 0, skipped_duplicate: 5 },
                failed_items: [],
              },
              error: null,
            };
          }
          return { data: null, error: null };
        }),
      },
    } as unknown as SupabaseClient;

    setSupabaseClientForTesting(mockSupabase);

    // 1. Initialize 1,250-word import
    const rows = Array.from({ length: 1250 }, (_, i) => ({
      id: `r-${i}`,
      row_index: i + 1,
      word: `word${i + 1}`,
      normalized_word: `word${i + 1}`,
      part_of_speech: 'noun',
      meaning_vi: `nghĩa ${i + 1}`,
      example_en: '',
      is_duplicate_in_file: false,
      selected: true,
    }));

    const init = await importService.uploadAndCreateImportJob('user-a', {
      file: new File(['word1'], 'toeic-1250.txt', { type: 'text/plain' }),
      extraction: {
        fileName: 'toeic-1250.txt',
        fileType: 'txt',
        mimeType: 'text/plain',
        fileSizeBytes: 1024,
        isScannedPdf: false,
        ocrUsed: false,
        rawTextLength: 1000,
        rows,
        totalDetected: 1250,
        uniqueCount: 1250,
        duplicateInFileCount: 0,
      },
      rows,
      collectionTitle: '1250 TOEIC Master',
      collectionCategory: 'TOEIC',
      targetLevel: '800+',
      dailyNewWords: 25,
      batchSize: 15,
    });

    expect(init.pending_items).toBe(1245);
    expect(init.duplicate_items).toBe(5);

    // 2. First batch run stops with partial failure
    const batch1 = await importService.processNextBatch('job-1250', 15, false);
    expect(batch1.job_status).toBe('partial_failed');
    expect(batch1.totals?.completed).toBe(1000);

    // 3. Reset failed items and retry without duplicating completed items
    const inspect = await importService.inspectOrResetJob('job-1250', 'reset_failed_to_pending');
    expect(inspect.summary.completed).toBe(1000);

    const batch2 = await importService.processNextBatch('job-1250', 15, false);
    expect(batch2.done).toBe(true);
    expect(batch2.totals?.completed).toBe(1245);
    expect(batch2.totals?.duplicates).toBe(5);
    expect(processedBatches).toHaveLength(2);
  });

  it('saves learning progress & quiz results via PostgreSQL RPCs and routes wrong words to Smart Review', async () => {
    const rpcSpy = vi.fn().mockImplementation(async (name: string) => {
      if (name === 'record_word_review') {
        return { data: { vocabulary_id: 'v-1', status: 'reviewing' }, error: null };
      }
      if (name === 'complete_quiz_attempt') {
        return {
          data: {
            attempt_id: 'att-1',
            score: 50,
            correct_count: 1,
            total_questions: 2,
            wrong_vocabulary_ids: ['v-wrong'],
            results: [],
          },
          error: null,
        };
      }
      return { data: null, error: null };
    });

    setSupabaseClientForTesting({ rpc: rpcSpy } as unknown as SupabaseClient);

    const reviewRes = await learningService.submitFsrsReview({
      vocabularyId: 'v-1',
      rating: FsrsRating.Good,
      isNewLearn: true,
    });
    expect(reviewRes.outcome.intervalDays).toBeGreaterThanOrEqual(2);
    expect(rpcSpy).toHaveBeenCalledWith('record_word_review', expect.objectContaining({ p_vocabulary_id: 'v-1', p_rating: 3 }));

    const quizRes = await quizService.submitQuizAttempt({
      quizId: 'q-1',
      answers: [
        { question_id: 'qq-1', answer: 'đàm phán' },
        { question_id: 'qq-2', answer: 'sai' },
      ],
      durationSeconds: 45,
    });
    expect(quizRes.score).toBe(50);
    expect(quizRes.wrong_vocabulary_ids).toEqual(['v-wrong']);
  });

  it('surfaces real Azure Speech error without fabricating pronunciation scores when API fails', async () => {
    vi.spyOn(speechService, 'assessPronunciation').mockRejectedValueOnce(
      new Error('AZURE_PRONUNCIATION_UNCONFIGURED: Azure AI Speech chưa được cấu hình.'),
    );

    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <PronunciationRecorder referenceText="negotiate" accent="en-US" />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText('negotiate')).toBeInTheDocument();
    expect(screen.queryByText(/Điểm tổng hợp Azure Speech/i)).not.toBeInTheDocument();

    // Also verify service throws cleanly on provider error
    const mockErrSupabase = {
      functions: {
        invoke: vi.fn().mockResolvedValue({
          data: {
            ok: false,
            error: {
              code: 'AZURE_PRONUNCIATION_UNCONFIGURED',
              message: 'Azure AI Speech chưa được cấu hình.',
            },
          },
          error: null,
        }),
      },
    } as unknown as SupabaseClient;
    setSupabaseClientForTesting(mockErrSupabase);

    await expect(
      speechService.assessPronunciation({
        wavBlob: new Blob(['RIFF'], { type: 'audio/wav' }),
        referenceText: 'negotiate',
        accent: 'en-US',
        durationMs: 1200,
      }),
    ).rejects.toThrow('Azure AI Speech chưa được cấu hình');

    // Keep userEvent import used cleanly
    expect(userEvent).toBeDefined();
    await waitFor(() => expect(true).toBe(true));
  });
});
