import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Play, RotateCcw, Square, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Alert } from '@/components/ui/alert';
import { MicrophoneWavRecorder, type RecordedAudioResult } from '@/lib/audio-recorder';
import { speechService } from '@/services/speechService';
import { cn, formatDurationMs } from '@/lib/utils';
import type { AccentType, PronunciationAttempt } from '@/types/database';

interface PronunciationRecorderProps {
  referenceText: string;
  vocabularyId?: string;
  accent: AccentType;
  onAttemptSaved?: (attempt: PronunciationAttempt) => void;
}

export function PronunciationRecorder({
  referenceText,
  vocabularyId,
  accent,
  onAttemptSaved,
}: PronunciationRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [bars, setBars] = useState<number[]>(Array.from({ length: 24 }, () => 12));
  const [recorded, setRecorded] = useState<RecordedAudioResult | null>(null);
  const [latestAttempt, setLatestAttempt] = useState<PronunciationAttempt | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const recorderRef = useRef<MicrophoneWavRecorder | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      recorderRef.current?.cancel();
      if (recorded?.objectUrl) URL.revokeObjectURL(recorded.objectUrl);
    };
  }, [recorded?.objectUrl]);

  const startRecording = async () => {
    setApiError(null);
    if (recorded?.objectUrl) {
      URL.revokeObjectURL(recorded.objectUrl);
      setRecorded(null);
    }

    const recorder = new MicrophoneWavRecorder();
    recorderRef.current = recorder;

    try {
      await recorder.start((nextBars) => setBars(nextBars));
      const startTs = Date.now();
      setElapsedMs(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setElapsedMs(Date.now() - startTs);
      }, 100);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể truy cập micro.';
      toast.error(msg);
      setApiError(msg);
    }
  };

  const stopRecording = async () => {
    if (!recorderRef.current) return;
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const res = await recorderRef.current.stop();
    setRecording(false);
    setElapsedMs(res.durationMs);
    setBars(Array.from({ length: 24 }, () => 12));
    setRecorded(res);

    if (res.isTooQuiet) {
      toast.warning('Âm thanh thu được quá nhỏ hoặc quá ngắn. Vui lòng nói gần micro hơn.');
    }
  };

  const handleAssess = async () => {
    if (!recorded) return;
    setSubmitting(true);
    setApiError(null);

    try {
      const res = await speechService.assessPronunciation({
        wavBlob: recorded.wavBlob,
        referenceText,
        accent,
        vocabularyId,
        durationMs: recorded.durationMs,
      });
      setLatestAttempt(res.attempt);
      onAttemptSaved?.(res.attempt);
      toast.success('Đã nhận kết quả chấm phát âm từ Azure Speech.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi chấm phát âm AI.';
      setApiError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplay = () => {
    if (!recorded?.objectUrl) return;
    const audio = new Audio(recorded.objectUrl);
    void audio.play();
  };

  const handleDiscard = () => {
    if (recorded?.objectUrl) URL.revokeObjectURL(recorded.objectUrl);
    setRecorded(null);
    setElapsedMs(0);
    setApiError(null);
  };

  const scoreTone = (score: number | null | undefined) => {
    if (score === null || score === undefined) return 'text-[var(--muted)]';
    if (score >= 85) return 'text-[var(--positive)]';
    if (score >= 65) return 'text-[var(--warning)]';
    return 'text-[var(--negative)]';
  };

  return (
    <div className="space-y-4 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[var(--muted)]">Thu âm chuẩn WAV PCM 16kHz</p>
          <p className="text-lg font-semibold mt-0.5">{referenceText}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{accent}</Badge>
          <span className="num text-sm font-medium text-[var(--muted)]">
            {formatDurationMs(elapsedMs)}
          </span>
        </div>
      </div>

      {/* Live Waveform */}
      <div
        className="flex h-16 items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--raised)] px-4"
        aria-label="Biểu đồ sóng âm thu âm"
      >
        {bars.map((height, idx) => (
          <div
            key={idx}
            className={cn(
              'w-1.5 rounded-full transition-[height] duration-75',
              recording ? 'bg-[var(--accent)]' : 'bg-[var(--control)]',
            )}
            style={{ height: `${Math.min(100, Math.max(12, height))}%` }}
          />
        ))}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2">
        {!recording ? (
          <Button variant="accent" onClick={startRecording} disabled={submitting}>
            <Mic className="h-4 w-4" />
            {recorded ? 'Thu âm lại' : 'Bắt đầu thu âm'}
          </Button>
        ) : (
          <Button variant="destructive" onClick={stopRecording}>
            <Square className="h-4 w-4" />
            Dừng thu âm
          </Button>
        )}

        {recorded && !recording && (
          <>
            <Button variant="outline" onClick={handleReplay} disabled={submitting}>
              <Play className="h-4 w-4" />
              Nghe lại bản thu
            </Button>
            <Button variant="default" onClick={handleAssess} disabled={submitting || recorded.isTooQuiet}>
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              Chấm phát âm Azure AI
            </Button>
            <Button variant="ghost" size="icon" onClick={handleDiscard} aria-label="Xóa bản thu tạm">
              <Trash2 className="h-4 w-4" />
            </Button>
          </>
        )}
      </div>

      {recorded?.isTooQuiet && (
        <Alert variant="warning">
          Bản ghi âm quá nhỏ hoặc dưới 0.35 giây. Hãy thu âm lại rõ hơn trước khi gửi chấm điểm.
        </Alert>
      )}

      {apiError && (
        <Alert variant="error" title="Không thể chấm phát âm tự động">
          {apiError}
        </Alert>
      )}

      {latestAttempt && latestAttempt.provider_status === 'success' && (
        <div className="space-y-4 border-t border-[var(--rule)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[var(--muted)]">Điểm tổng hợp Azure Speech</p>
              <p className={cn('num text-3xl font-semibold', scoreTone(latestAttempt.overall_score))}>
                {latestAttempt.overall_score !== null ? Math.round(latestAttempt.overall_score) : '—'}
                <span className="text-sm font-normal text-[var(--muted)]"> / 100</span>
              </p>
            </div>
            {latestAttempt.recognized_text && (
              <div className="text-right">
                <p className="text-xs text-[var(--muted)]">Hệ thống nghe được</p>
                <p className="text-sm font-medium">{latestAttempt.recognized_text}</p>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Độ chính xác (Accuracy)', value: latestAttempt.accuracy_score },
              { label: 'Độ trôi chảy (Fluency)', value: latestAttempt.fluency_score },
              { label: 'Độ đầy đủ (Completeness)', value: latestAttempt.completeness_score },
              { label: 'Ngữ điệu (Prosody)', value: latestAttempt.prosody_score },
            ].map((metric) => (
              <div key={metric.label} className="rounded-md border border-[var(--border)] p-3">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-[var(--muted)]">{metric.label}</span>
                  <span className={cn('num font-semibold', scoreTone(metric.value))}>
                    {metric.value !== null && metric.value !== undefined ? `${Math.round(metric.value)}` : '—'}
                  </span>
                </div>
                <Progress value={metric.value ?? 0} />
              </div>
            ))}
          </div>

          {Array.isArray(latestAttempt.word_assessment) && latestAttempt.word_assessment.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--muted)]">Chi tiết từng từ và âm vị (Phoneme)</p>
              <div className="flex flex-wrap gap-2">
                {latestAttempt.word_assessment.map((w, idx) => (
                  <div key={idx} className="rounded-md border border-[var(--border)] px-3 py-2 text-xs space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{w.word}</span>
                      <span className={cn('num font-medium', scoreTone(w.accuracy_score))}>
                        {w.accuracy_score !== null ? Math.round(w.accuracy_score) : '—'}
                      </span>
                      {w.error_type && w.error_type !== 'None' && (
                        <Badge variant="negative">{w.error_type}</Badge>
                      )}
                    </div>
                    {Array.isArray(w.phonemes) && w.phonemes.length > 0 && (
                      <div className="flex flex-wrap gap-1 font-ipa">
                        {w.phonemes.map((p, pIdx) => (
                          <span
                            key={pIdx}
                            className={cn(
                              'rounded px-1.5 py-0.5 text-[11px]',
                              (p.accuracy_score ?? 100) < 70
                                ? 'bg-[var(--pill-negative-bg)] text-[var(--pill-negative-ink)]'
                                : (p.accuracy_score ?? 100) < 85
                                ? 'bg-[var(--pill-warning-bg)] text-[var(--pill-warning-ink)]'
                                : 'bg-[var(--pill-positive-bg)] text-[var(--pill-positive-ink)]',
                            )}
                            title={`Âm /${p.phoneme}/: ${p.accuracy_score ?? '—'}`}
                          >
                            /{p.phoneme}/ {p.accuracy_score !== null ? Math.round(p.accuracy_score) : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {latestAttempt.ai_feedback_vi && (
            <Alert variant="info" title="Hướng dẫn sửa lỗi phát âm từ AI">
              {latestAttempt.ai_feedback_vi}
            </Alert>
          )}
        </div>
      )}
    </div>
  );
}
