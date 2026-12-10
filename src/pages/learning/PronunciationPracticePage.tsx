import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/useAuth';
import { vocabularyService } from '@/services/vocabularyService';
import { speechService } from '@/services/speechService';
import { SpeakButton } from '@/components/vocabulary/SpeakButton';
import { PronunciationRecorder } from '@/components/pronunciation/PronunciationRecorder';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { SelectNative } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTimeVi, formatDurationMs } from '@/lib/utils';
import type { AccentType } from '@/types/database';

export function PronunciationPracticePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [accent, setAccent] = useState<AccentType>('en-US');
  const [selectedVocabId, setSelectedVocabId] = useState('');
  const [customText, setCustomText] = useState('');

  const { data: words = [] } = useQuery({
    queryKey: ['pronunciation-words', user?.id],
    queryFn: () => vocabularyService.listVocabulary({ limit: 150 }),
    enabled: Boolean(user?.id),
  });

  const { data: attempts = [] } = useQuery({
    queryKey: ['pronunciation-history', user?.id],
    queryFn: () => speechService.listPronunciationHistory(),
    enabled: Boolean(user?.id),
  });

  const { data: recordings = [] } = useQuery({
    queryKey: ['audio-recordings', user?.id],
    queryFn: () => speechService.listAudioRecordings(),
    enabled: Boolean(user?.id),
  });

  const selectedVocab = words.find((w) => w.id === selectedVocabId) ?? words[0];
  const referenceText = customText.trim() || selectedVocab?.word || 'negotiate';

  const handleReplayStoredRecording = async (storagePath: string) => {
    try {
      const url = await speechService.getSignedRecordingUrl(storagePath);
      const audio = new Audio(url);
      await audio.play();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể phát lại bản ghi âm.');
    }
  };

  const handleDeleteRecording = async (id: string, storagePath: string) => {
    try {
      await speechService.deleteAudioRecording(id, storagePath);
      await queryClient.invalidateQueries({ queryKey: ['audio-recordings', user?.id] });
      await queryClient.invalidateQueries({ queryKey: ['pronunciation-history', user?.id] });
      toast.success('Đã xóa bản ghi âm khỏi Storage riêng tư.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xóa bản ghi âm.');
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Thu âm &amp; Chấm phát âm AI</h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Nghe mẫu chuẩn Azure TTS, thu âm trực tiếp định dạng WAV 16kHz và nhận điểm thực tế từ
          Azure Pronunciation Assessment. Không bao giờ giả lập điểm khi API lỗi.
        </p>
      </div>

      {/* Selector */}
      <Card>
        <CardContent className="pt-5 grid gap-4 sm:grid-cols-3 items-end">
          <div className="space-y-1.5">
            <Label htmlFor="pron-vocab">Chọn từ vựng trong kho</Label>
            <SelectNative
              id="pron-vocab"
              value={selectedVocab?.id ?? ''}
              onChange={(e) => {
                setSelectedVocabId(e.target.value);
                setCustomText('');
              }}
            >
              {words.length === 0 ? (
                <option value="">Chưa có từ (dùng câu mẫu bên cạnh)</option>
              ) : (
                words.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.word} — {w.meaning_vi}
                  </option>
                ))
              )}
            </SelectNative>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pron-custom">Hoặc nhập câu / cụm từ TOEIC tùy ý</Label>
            <Input
              id="pron-custom"
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="Ví dụ: Please confirm the quarterly budget."
            />
          </div>

          <div className="flex items-center gap-2">
            <SelectNative
              value={accent}
              onChange={(e) => setAccent(e.target.value as AccentType)}
              aria-label="Chọn giọng chấm"
              className="w-32"
            >
              <option value="en-US">en-US</option>
              <option value="en-GB">en-GB</option>
            </SelectNative>
            <SpeakButton
              text={referenceText}
              vocabularyId={selectedVocab?.id}
              accent={accent}
              label="Nghe mẫu"
              size="default"
            />
          </div>
        </CardContent>
      </Card>

      {/* Recorder */}
      <PronunciationRecorder
        referenceText={referenceText}
        vocabularyId={customText.trim() ? undefined : selectedVocab?.id}
        accent={accent}
        onAttemptSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ['pronunciation-history', user?.id] });
          void queryClient.invalidateQueries({ queryKey: ['audio-recordings', user?.id] });
          void queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
        }}
      />

      {/* History & Comparison */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Lịch sử chấm phát âm &amp; So sánh tiến bộ</CardTitle>
          <CardDescription>
            Tất cả lượt chấm từ Azure Speech lưu trực tiếp trên Supabase PostgreSQL
          </CardDescription>
        </CardHeader>
        <CardContent>
          {attempts.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--muted)]">
              Chưa có lượt chấm phát âm nào.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Thời gian</TableHead>
                  <TableHead>Mẫu đọc</TableHead>
                  <TableHead>Trạng thái API</TableHead>
                  <TableHead className="text-right">Tổng</TableHead>
                  <TableHead className="text-right">Accuracy</TableHead>
                  <TableHead className="text-right">Fluency</TableHead>
                  <TableHead className="text-right">Completeness</TableHead>
                  <TableHead className="text-right">Prosody</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attempts.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="text-xs text-[var(--muted)]">
                      {formatDateTimeVi(a.created_at)}
                    </TableCell>
                    <TableCell className="font-medium max-w-[200px] truncate">
                      {a.reference_text}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          a.provider_status === 'success'
                            ? 'positive'
                            : a.provider_status === 'unconfigured'
                            ? 'warning'
                            : 'negative'
                        }
                      >
                        {a.provider_status === 'success'
                          ? 'Azure OK'
                          : a.provider_status === 'unconfigured'
                          ? 'Chưa cấu hình'
                          : 'Lỗi API'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right num font-semibold">
                      {a.overall_score !== null ? Math.round(a.overall_score) : '—'}
                    </TableCell>
                    <TableCell className="text-right num">
                      {a.accuracy_score !== null ? Math.round(a.accuracy_score) : '—'}
                    </TableCell>
                    <TableCell className="text-right num">
                      {a.fluency_score !== null ? Math.round(a.fluency_score) : '—'}
                    </TableCell>
                    <TableCell className="text-right num">
                      {a.completeness_score !== null ? Math.round(a.completeness_score) : '—'}
                    </TableCell>
                    <TableCell className="text-right num">
                      {a.prosody_score !== null ? Math.round(a.prosody_score) : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Private Recordings Management */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Bản thu âm riêng tư của bạn</CardTitle>
          <CardDescription>
            Lưu trong bucket private <code>user-recordings</code> theo user ID. Bạn toàn quyền nghe
            lại hoặc xóa.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {recordings.length === 0 ? (
            <p className="py-4 text-center text-sm text-[var(--muted)]">
              Chưa có bản ghi âm nào được lưu.
            </p>
          ) : (
            <div className="divide-y divide-[var(--rule)]">
              {recordings.map((rec) => (
                <div key={rec.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-medium">
                      Bản ghi WAV · <span className="num">{formatDurationMs(rec.duration_ms)}</span>
                    </p>
                    <p className="text-xs text-[var(--muted)]">
                      {formatDateTimeVi(rec.created_at)} ·{' '}
                      <span className="num">{Math.round(rec.file_size_bytes / 1024)} KB</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleReplayStoredRecording(rec.storage_path)}
                    >
                      <Play className="h-3.5 w-3.5" />
                      Nghe lại
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => void handleDeleteRecording(rec.id, rec.storage_path)}
                      aria-label="Xóa bản thu âm"
                    >
                      <Trash2 className="h-4 w-4 text-[var(--negative)]" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
