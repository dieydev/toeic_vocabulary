import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Loader2, Play, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/useAuth';
import { useAppStore } from '@/stores/appStore';
import { importService } from '@/services/importService';
import { normalizeEnglishWord, type ExtractionProgress } from '@/lib/document-parser';
import type { ParsedImportRow } from '@/schemas/vocabulary';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Alert, SelectNative } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const PAGE_SIZE = 50;

export function ImportPreviewPage() {
  const { user, settings } = useAuth();
  const navigate = useNavigate();
  const pendingImport = useAppStore((s) => s.pendingImport);
  const setPendingImport = useAppStore((s) => s.setPendingImport);

  const [rows, setRows] = useState<ParsedImportRow[]>(() => pendingImport?.extraction.rows ?? []);
  const [collectionTitle, setCollectionTitle] = useState(
    () => pendingImport?.extraction.fileName.replace(/\.[^.]+$/, '') || 'Bộ từ vựng TOEIC',
  );
  const [category, setCategory] = useState('TOEIC Business');
  const [targetLevel, setTargetLevel] = useState('650+');
  const [dailyGoal, setDailyGoal] = useState<number>(settings?.daily_new_words_goal ?? 20);
  const [batchSize, setBatchSize] = useState<number>(15);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [pipelinePhase, setPipelinePhase] = useState<
    'idle' | 'uploading' | 'analyzing' | 'verifying' | 'completed' | 'partial_failed' | 'failed'
  >('idle');
  const [pipelineMessage, setPipelineMessage] = useState('');
  const [pipelinePercent, setPipelinePercent] = useState(0);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [totals, setTotals] = useState<{
    completed: number;
    failed: number;
    duplicates: number;
    pending: number;
  } | null>(null);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.word.toLowerCase().includes(q) ||
        (r.meaning_vi ?? '').toLowerCase().includes(q),
    );
  }, [rows, search]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pagedRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const selectedCount = rows.filter((r) => r.selected).length;
  const duplicateCount = rows.filter((r) => r.is_duplicate_in_file).length;

  if (!pendingImport) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Xem trước dữ liệu Import</h1>
        <Alert variant="info">
          Chưa có tệp tài liệu nào được tải lên để xem trước. Vui lòng chọn tệp từ trang Upload.
        </Alert>
        <Link to="/upload">
          <Button variant="accent">Đi tới trang Upload tài liệu</Button>
        </Link>
      </div>
    );
  }

  const updateRow = (id: string, patch: Partial<ParsedImportRow>) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const nextWord = patch.word !== undefined ? patch.word : r.word;
        return {
          ...r,
          ...patch,
          normalized_word: normalizeEnglishWord(nextWord),
        };
      }),
    );
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const runBatchLoop = async (jobId: string, retryFailedOnly: boolean) => {
    let done = false;
    let safetyLoops = 0;

    while (!done && safetyLoops < 150) {
      safetyLoops += 1;
      const res = await importService.processNextBatch(jobId, batchSize, retryFailedOnly);
      done = Boolean(res.done);
      if (res.totals) {
        setTotals(res.totals);
        const totalAll = Math.max(
          1,
          res.totals.completed + res.totals.failed + res.totals.duplicates + res.totals.pending,
        );
        const processed = res.totals.completed + res.totals.failed + res.totals.duplicates;
        setPipelinePercent(Math.round((processed / totalAll) * 100));
        setPipelineMessage(
          `Đang phân tích AI: ${res.totals.completed} hoàn thành · ${res.totals.duplicates} trùng · ${res.totals.failed} lỗi · ${res.totals.pending} đang chờ`,
        );
      }

      if (res.job_status === 'partial_failed') {
        setPipelinePhase('partial_failed');
        break;
      }
    }

    if (done) {
      setPipelinePhase('completed');
      setPipelinePercent(100);
      setPipelineMessage('Hoàn tất phân tích toàn bộ danh sách từ vựng và tạo lịch học.');
    }
  };

  const handleStartImport = async () => {
    if (!user?.id) return;
    if (selectedCount === 0) {
      toast.error('Vui lòng chọn ít nhất 1 từ vựng để import.');
      return;
    }

    setPipelinePhase('uploading');
    setPipelinePercent(10);
    setPipelineMessage('Đang upload tài liệu gốc lên Supabase Storage và khởi tạo job...');

    try {
      const created = await importService.uploadAndCreateImportJob(user.id, {
        file: pendingImport.file,
        extraction: pendingImport.extraction,
        rows,
        collectionTitle,
        collectionCategory: category,
        targetLevel,
        dailyNewWords: dailyGoal,
        batchSize,
      });

      setActiveJobId(created.job_id);
      setActiveCollectionId(created.collection_id);
      setTotals({
        completed: 0,
        failed: 0,
        duplicates: created.duplicate_items,
        pending: created.pending_items,
      });

      if (created.pending_items === 0) {
        setPipelinePhase('completed');
        setPipelinePercent(100);
        setPipelineMessage(
          `Tất cả ${created.duplicate_items} từ đã tồn tại trong kho cá nhân nên đã được liên kết vào bộ từ mới mà không tạo trùng.`,
        );
        return;
      }

      setPipelinePhase('analyzing');
      await runBatchLoop(created.job_id, false);
      toast.success('Đã xử lý xong batch phân tích từ vựng.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi khi chạy pipeline import.';
      setPipelinePhase('failed');
      setPipelineMessage(msg);
      toast.error(msg);
    }
  };

  const handleRetryFailed = async () => {
    if (!activeJobId) return;
    setPipelinePhase('analyzing');
    try {
      await importService.inspectOrResetJob(activeJobId, 'reset_failed_to_pending');
      await runBatchLoop(activeJobId, false);
    } catch (err) {
      setPipelinePhase('partial_failed');
      toast.error(err instanceof Error ? err.message : 'Không thể chạy lại các từ lỗi.');
    }
  };

  const extractionInfo: ExtractionProgress | null = null;
  void extractionInfo;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/upload"
            className="inline-flex items-center gap-1 text-xs text-[var(--muted)] hover:text-[var(--text)] mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Chọn tệp khác
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Xem trước &amp; Chuẩn hóa từ vựng</h1>
          <p className="text-sm text-[var(--muted)] mt-0.5">
            Tệp: <span className="font-medium text-[var(--text)]">{pendingImport.extraction.fileName}</span> · Phát
            hiện <span className="num font-medium">{rows.length}</span> dòng · Đã chọn{' '}
            <span className="num font-medium">{selectedCount}</span> · Trùng trong tệp:{' '}
            <span className="num font-medium">{duplicateCount}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {pendingImport.extraction.ocrUsed && (
            <Badge variant="warning">Đã trích xuất qua OCR (PDF scan)</Badge>
          )}
          <Button
            variant="accent"
            disabled={pipelinePhase === 'uploading' || pipelinePhase === 'analyzing'}
            onClick={() => void handleStartImport()}
          >
            {pipelinePhase === 'uploading' || pipelinePhase === 'analyzing' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            Tạo bộ từ &amp; Phân tích AI ({selectedCount} từ)
          </Button>
        </div>
      </div>

      {/* Live Pipeline Progress */}
      {pipelinePhase !== 'idle' && (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Tiến độ xử lý Import &amp; Phân tích AI</CardTitle>
              <Badge
                variant={
                  pipelinePhase === 'completed'
                    ? 'positive'
                    : pipelinePhase === 'failed' || pipelinePhase === 'partial_failed'
                    ? 'negative'
                    : 'accent'
                }
              >
                {pipelinePhase === 'uploading'
                  ? 'Đang upload'
                  : pipelinePhase === 'analyzing'
                  ? 'Đang phân tích'
                  : pipelinePhase === 'verifying'
                  ? 'Đang kiểm tra'
                  : pipelinePhase === 'completed'
                  ? 'Hoàn thành'
                  : 'Cần thử lại'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <Progress value={pipelinePercent} />
            <p className="text-sm text-[var(--muted)]">{pipelineMessage}</p>
            {totals && (
              <div className="flex flex-wrap gap-3 text-xs num">
                <span>Hoàn thành: {totals.completed}</span>
                <span>Bỏ qua trùng: {totals.duplicates}</span>
                <span className="text-[var(--negative)]">Lỗi: {totals.failed}</span>
                <span>Chờ xử lý: {totals.pending}</span>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {(pipelinePhase === 'partial_failed' || pipelinePhase === 'failed') && activeJobId && (
                <Button variant="outline" size="sm" onClick={() => void handleRetryFailed()}>
                  Thử lại các mục bị lỗi
                </Button>
              )}
              {pipelinePhase === 'completed' && activeCollectionId && (
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => {
                    setPendingImport(null);
                    navigate(`/collections?id=${activeCollectionId}`);
                  }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Mở bộ từ vừa tạo
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Thiết lập bộ từ &amp; Lịch học</CardTitle>
          <CardDescription>
            Hệ thống sẽ tự chia bộ từ thành các ngày học dựa trên số từ mới mỗi ngày
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1.5 lg:col-span-2">
            <Label htmlFor="col-title">Tên bộ từ vựng</Label>
            <Input
              id="col-title"
              value={collectionTitle}
              onChange={(e) => setCollectionTitle(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="col-category">Chủ đề chính</Label>
            <Input
              id="col-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="col-level">Trình độ mục tiêu</Label>
            <SelectNative
              id="col-level"
              value={targetLevel}
              onChange={(e) => setTargetLevel(e.target.value)}
            >
              <option value="450+">450+ TOEIC</option>
              <option value="650+">650+ TOEIC</option>
              <option value="800+">800+ TOEIC</option>
              <option value="900+">900+ TOEIC</option>
            </SelectNative>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="col-daily">Từ/ngày</Label>
              <Input
                id="col-daily"
                type="number"
                min={5}
                max={150}
                value={dailyGoal}
                onChange={(e) => setDailyGoal(Number(e.target.value) || 20)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="col-batch">Batch AI</Label>
              <Input
                id="col-batch"
                type="number"
                min={5}
                max={25}
                value={batchSize}
                onChange={(e) => setBatchSize(Math.min(25, Math.max(1, Number(e.target.value) || 15)))}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Editable Table */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-base">Danh sách từ trích xuất ({filteredRows.length})</CardTitle>
            <CardDescription>
              Bạn có thể sửa trực tiếp từ, loại từ, nghĩa có sẵn hoặc bỏ chọn từ trùng trước khi lưu
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="Tìm từ hoặc nghĩa..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-56 h-9"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRows((prev) => prev.filter((r) => !r.is_duplicate_in_file))}
            >
              Xóa tất cả từ trùng ({duplicateCount})
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">Chọn</TableHead>
                <TableHead className="w-14 text-right">#</TableHead>
                <TableHead>Từ tiếng Anh</TableHead>
                <TableHead className="w-28">Loại từ</TableHead>
                <TableHead>Nghĩa tiếng Việt (nếu có)</TableHead>
                <TableHead className="w-28">Trạng thái</TableHead>
                <TableHead className="w-12 text-right">Xóa</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedRows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={(e) => updateRow(row.id, { selected: e.target.checked })}
                      aria-label={`Chọn từ ${row.word}`}
                    />
                  </TableCell>
                  <TableCell className="text-right num text-xs text-[var(--muted)]">
                    {row.row_index}
                  </TableCell>
                  <TableCell>
                    <Input
                      value={row.word}
                      onChange={(e) => updateRow(row.id, { word: e.target.value })}
                      className="h-8 text-sm font-medium"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={row.part_of_speech ?? ''}
                      placeholder="n / v / adj"
                      onChange={(e) => updateRow(row.id, { part_of_speech: e.target.value })}
                      className="h-8 text-xs"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={row.meaning_vi ?? ''}
                      placeholder="AI sẽ phân tích nếu để trống"
                      onChange={(e) => updateRow(row.id, { meaning_vi: e.target.value })}
                      className="h-8 text-xs"
                    />
                  </TableCell>
                  <TableCell>
                    {row.is_duplicate_in_file ? (
                      <Badge variant="warning">Trùng trong file</Badge>
                    ) : (
                      <Badge variant="positive">Hợp lệ</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => removeRow(row.id)}
                      aria-label={`Xóa dòng ${row.word}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="mt-4 flex items-center justify-between text-xs text-[var(--muted)]">
            <span className="num">
              Trang {page} / {totalPages} ({filteredRows.length} mục)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Trang trước
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Trang sau
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
