import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, FileText, Loader2, RefreshCw, UploadCloud } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/useAuth';
import { useAppStore } from '@/stores/appStore';
import { extractVocabularyFromFile, type ExtractionProgress } from '@/lib/document-parser';
import { importService } from '@/services/importService';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Alert } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTimeVi, IMPORT_STATUS_LABELS } from '@/lib/utils';
import type { ImportJob } from '@/types/database';

export function UploadDocumentPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setPendingImport = useAppStore((s) => s.setPendingImport);

  const [dragging, setDragging] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [progress, setProgress] = useState<ExtractionProgress | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);

  const { data: jobs = [], isLoading: jobsLoading } = useQuery({
    queryKey: ['import-jobs', user?.id],
    queryFn: () => importService.listImportJobs(),
    enabled: Boolean(user?.id),
  });

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setExtractError(null);
    setExtracting(true);
    setProgress({ stage: 'validating', percent: 5, message: 'Đang kiểm tra tệp tài liệu...' });

    try {
      const result = await extractVocabularyFromFile(file, (p) => setProgress(p));
      if (result.totalDetected === 0) {
        throw new Error(
          'Không tìm thấy từ vựng tiếng Anh hợp lệ trong tài liệu. Kiểm tra lại định dạng hoặc nội dung tệp.',
        );
      }

      setPendingImport({ file, extraction: result });
      toast.success(
        `Đã trích xuất ${result.uniqueCount} từ duy nhất${
          result.ocrUsed ? ' (qua OCR PDF scan)' : ''
        }.`,
      );
      navigate('/import-preview');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi đọc tài liệu.';
      setExtractError(msg);
      toast.error(msg);
    } finally {
      setExtracting(false);
    }
  };

  const handleLoadBuiltInDataset = async () => {
    setExtractError(null);
    setExtracting(true);
    try {
      const response = await fetch('/data/1000-toeic-mochimochi.csv');
      if (!response.ok) {
        throw new Error('Không tìm thấy tệp dữ liệu 1.000 từ có sẵn.');
      }
      const blob = await response.blob();
      const file = new File([blob], '1000-toeic-mochimochi.csv', { type: 'text/csv' });
      await handleFileSelected(file);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể nạp bộ dữ liệu có sẵn.';
      setExtractError(msg);
      toast.error(msg);
      setExtracting(false);
    }
  };

  const handleResumeOrRetryJob = async (job: ImportJob, retryFailedOnly: boolean) => {
    setRetryingJobId(job.id);
    try {
      if (retryFailedOnly) {
        await importService.inspectOrResetJob(job.id, 'reset_failed_to_pending');
      }

      let done = false;
      let loops = 0;
      while (!done && loops < 120) {
        loops += 1;
        const res = await importService.processNextBatch(job.id, job.batch_size || 15, false);
        done = Boolean(res.done);
        await queryClient.invalidateQueries({ queryKey: ['import-jobs', user?.id] });
      }

      toast.success('Đã hoàn tất chạy lại batch cho tác vụ import.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Thử lại tác vụ thất bại.');
    } finally {
      setRetryingJobId(null);
      await queryClient.invalidateQueries({ queryKey: ['import-jobs', user?.id] });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Tải lên tài liệu 1.250 từ TOEIC</h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Hỗ trợ PDF có lớp văn bản, PDF scan (tự động OCR), Word (.docx), Excel (.xlsx/.xls), CSV
          và TXT. Tự động chia batch nhỏ có checkpoint để xử lý ổn định 1.250+ từ.
        </p>
      </div>

      {/* Dropzone */}
      <Card>
        <CardContent className="pt-6">
          <label
            htmlFor="vocab-file-input"
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void handleFileSelected(e.dataTransfer.files?.[0]);
            }}
            className={`flex flex-col items-center justify-center rounded-[var(--radius-card)] border-2 border-dashed p-10 text-center transition-colors cursor-pointer ${
              dragging
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]/30'
                : 'border-[var(--control)] hover:bg-[var(--raised)]/60'
            }`}
          >
            <UploadCloud className="h-9 w-9 text-[var(--accent)] mb-3" />
            <p className="text-base font-medium">
              Kéo thả tệp vào đây hoặc nhấn để chọn từ máy tính
            </p>
            <p className="text-xs text-[var(--muted)] mt-1">
              Định dạng hỗ trợ: .pdf, .docx, .doc, .xlsx, .xls, .csv, .txt · Tối đa 25 MB
            </p>
            <input
              id="vocab-file-input"
              type="file"
              accept=".pdf,.docx,.doc,.xlsx,.xls,.csv,.txt"
              className="sr-only"
              disabled={extracting}
              onChange={(e) => void handleFileSelected(e.target.files?.[0])}
            />
          </label>

          {extracting && progress && (
            <div className="mt-5 space-y-2 rounded-md border border-[var(--border)] p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 font-medium">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
                  {progress.message}
                </span>
                <span className="num text-xs text-[var(--muted)]">{progress.percent}%</span>
              </div>
              <Progress value={progress.percent} />
            </div>
          )}

          {extractError && (
            <Alert variant="error" title="Không thể đọc tài liệu" className="mt-4">
              {extractError}
            </Alert>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--raised)] p-4">
            <div>
              <p className="text-sm font-medium">
                Bộ dữ liệu đã trích xuất sẵn: 1.000 từ vựng TOEIC thông dụng nhất (MochiMochi)
              </p>
              <p className="text-xs text-[var(--muted)]">
                Đã làm sạch đủ 1.000 mục (kèm từ loại, phiên âm IPA và nghĩa tiếng Việt) để nạp vào
                kho cá nhân hoặc chạy phân tích AI.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href="/data/1000-toeic-mochimochi.csv"
                download="1000-toeic-mochimochi.csv"
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                Tải CSV
              </a>
              <Button
                variant="accent"
                size="sm"
                disabled={extracting}
                onClick={() => void handleLoadBuiltInDataset()}
              >
                Mở bản xem trước 1.000 từ
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Supported Format Guide */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <FileText className="h-4 w-4 text-[var(--accent)]" />
              PDF Văn bản &amp; PDF Scan
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-[var(--muted)]">
            Tự động đọc lớp văn bản bằng PDF.js. Nếu phát hiện file scan không có chữ, Tesseract OCR
            sẽ tự động nhận diện nội dung từng trang.
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[var(--positive)]" />
              Chống trùng &amp; Xem trước
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-[var(--muted)]">
            Chuẩn hóa chữ hoa/thường, phát hiện từ trùng trong tệp và từ đã tồn tại trong kho cá
            nhân trước khi chạy AI.
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-[var(--warning)]" />
              Xử lý Batch có Checkpoint
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-[var(--muted)]">
            Bộ 1.250 từ được chia thành từng batch 15 từ. Nếu gián đoạn hoặc lỗi một phần, chỉ thử
            lại mục lỗi mà không mất phần đã xong.
          </CardContent>
        </Card>
      </div>

      {/* Job History */}
      <Card>
        <CardHeader>
          <CardTitle>Lịch sử tác vụ Import</CardTitle>
          <CardDescription>Theo dõi tiến độ phân tích AI và khôi phục các tác vụ bị gián đoạn</CardDescription>
        </CardHeader>
        <CardContent>
          {jobsLoading ? (
            <p className="text-sm text-[var(--muted)] py-4">Đang tải lịch sử...</p>
          ) : jobs.length === 0 ? (
            <p className="text-sm text-[var(--muted)] py-6 text-center">
              Chưa có tác vụ import nào.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Thời gian tạo</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-right">Tổng từ</TableHead>
                  <TableHead className="text-right">Hoàn thành</TableHead>
                  <TableHead className="text-right">Trùng</TableHead>
                  <TableHead className="text-right">Lỗi</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobs.map((job) => {
                  const hasPending = job.processed_items < job.total_items && job.status !== 'completed';
                  const hasFailed = job.failed_items > 0 || job.status === 'partial_failed' || job.status === 'failed';
                  return (
                    <TableRow key={job.id}>
                      <TableCell className="text-xs">{formatDateTimeVi(job.created_at)}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            job.status === 'completed'
                              ? 'positive'
                              : hasFailed
                              ? 'negative'
                              : 'warning'
                          }
                        >
                          {IMPORT_STATUS_LABELS[job.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right num">{job.total_items}</TableCell>
                      <TableCell className="text-right num">{job.succeeded_items}</TableCell>
                      <TableCell className="text-right num">{job.duplicate_items}</TableCell>
                      <TableCell className="text-right num text-[var(--negative)]">
                        {job.failed_items}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex gap-1.5">
                          {hasFailed && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={retryingJobId === job.id}
                              onClick={() => void handleResumeOrRetryJob(job, true)}
                            >
                              {retryingJobId === job.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="h-3.5 w-3.5" />
                              )}
                              Thử lại lỗi
                            </Button>
                          )}
                          {hasPending && (
                            <Button
                              size="sm"
                              variant="accent"
                              disabled={retryingJobId === job.id}
                              onClick={() => void handleResumeOrRetryJob(job, false)}
                            >
                              Tiếp tục batch
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
