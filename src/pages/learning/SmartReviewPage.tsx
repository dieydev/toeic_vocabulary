import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Eye } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/useAuth';
import { learningService } from '@/services/learningService';
import {
  createInitialFsrsCard,
  FsrsRating,
  previewFsrsIntervals,
  type FsrsCardStateValue,
  type FsrsRatingValue,
} from '@/lib/fsrs';
import { SpeakButton } from '@/components/vocabulary/SpeakButton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatDateTimeVi, WORD_STATUS_LABELS } from '@/lib/utils';

export function SmartReviewPage() {
  const { user, settings } = useAuth();
  const queryClient = useQueryClient();
  const [revealed, setRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { data: dueWords = [], isLoading } = useQuery({
    queryKey: ['due-review-words', user?.id],
    queryFn: () => learningService.getDueReviewWords(60),
    enabled: Boolean(user?.id),
  });

  const current = dueWords[0];
  const schedule = current?.review_schedules?.[0];
  const progress = current?.user_word_progress?.[0];

  const intervalPreviews = useMemo(() => {
    if (!current) return null;
    const card = schedule
      ? {
          state: schedule.fsrs_state as FsrsCardStateValue,
          stability: schedule.stability,
          difficulty: schedule.difficulty,
          elapsedDays: schedule.elapsed_days,
          scheduledDays: schedule.scheduled_days,
          reps: schedule.reps,
          lapses: schedule.lapses,
          lastReviewAt: schedule.last_review_at ? new Date(schedule.last_review_at) : null,
        }
      : createInitialFsrsCard();
    return previewFsrsIntervals(card, Number(settings?.fsrs_desired_retention ?? 0.9));
  }, [current, schedule, settings?.fsrs_desired_retention]);

  const handleReview = async (rating: FsrsRatingValue) => {
    if (!current || submitting) return;
    setSubmitting(true);
    try {
      const res = await learningService.submitFsrsReview({
        vocabularyId: current.id,
        rating,
        currentSchedule: schedule ?? null,
        desiredRetention: Number(settings?.fsrs_desired_retention ?? 0.9),
        isNewLearn: false,
        markedUnknown: rating === FsrsRating.Again,
      });
      setRevealed(false);
      await queryClient.invalidateQueries({ queryKey: ['due-review-words', user?.id] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      toast.success(
        `Đã cập nhật lịch FSRS · Ôn lại sau ${
          res.outcome.intervalDays === 0 ? '10 phút' : `${res.outcome.intervalDays} ngày`
        }`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi cập nhật lịch ôn tập.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Ôn tập thông minh (Smart Review · FSRS)</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Tự động ưu tiên từ đến hạn ôn theo FSRS và các từ yếu / trả lời sai từ bài Quiz.
          </p>
        </div>
        <Badge variant="accent" className="num">
          {dueWords.length} từ cần ôn
        </Badge>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-[var(--muted)]">
            Đang tải danh sách ôn tập FSRS...
          </CardContent>
        </Card>
      ) : !current ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <CheckCircle2 className="h-10 w-10 text-[var(--positive)] mx-auto" />
            <p className="text-base font-medium">Bạn đã hoàn thành toàn bộ từ đến hạn ôn tập.</p>
            <p className="text-sm text-[var(--muted)]">
              Hệ thống sẽ tự động nhắc từ tiếp theo khi đến ngưỡng quên theo thuật toán FSRS.
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <Link to="/learn">
                <Button variant="accent">Học từ mới</Button>
              </Link>
              <Link to="/flashcards">
                <Button variant="outline">Luyện Flashcards tự do</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-3xl">{current.word}</CardTitle>
                    <Badge variant="neutral">{current.part_of_speech}</Badge>
                    <Badge variant={progress?.status === 'difficult' ? 'negative' : 'accent'}>
                      {WORD_STATUS_LABELS[progress?.status ?? 'new']}
                    </Badge>
                  </div>
                  <CardDescription className="font-ipa mt-1">
                    {current.ipa_us} · Số lần học: <span className="num">{progress?.study_count ?? 0}</span> ·
                    Đúng: <span className="num">{progress?.correct_count ?? 0}</span> · Sai:{' '}
                    <span className="num">{progress?.incorrect_count ?? 0}</span>
                  </CardDescription>
                </div>
                <SpeakButton text={current.word} vocabularyId={current.id} label="Nghe mẫu" />
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {!revealed ? (
                <div className="rounded-md border border-dashed border-[var(--control)] py-10 text-center space-y-3">
                  <p className="text-sm text-[var(--muted)]">
                    Hãy nhớ lại nghĩa và cách dùng trước khi mở đáp án.
                  </p>
                  <Button variant="outline" onClick={() => setRevealed(true)}>
                    <Eye className="h-4 w-4" />
                    Hiển thị đáp án
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-md bg-[var(--raised)] p-4 space-y-1.5">
                    <p className="text-lg font-semibold text-[var(--accent)]">{current.meaning_vi}</p>
                    {current.definition_en && (
                      <p className="text-sm text-[var(--muted)]">{current.definition_en}</p>
                    )}
                  </div>
                  {current.word_examples?.[0] && (
                    <div className="rounded-md border border-[var(--border)] p-3 text-sm">
                      <p className="font-medium">{current.word_examples[0].example_en}</p>
                      <p className="text-xs text-[var(--muted)] mt-0.5">
                        {current.word_examples[0].translation_vi}
                      </p>
                    </div>
                  )}

                  {/* FSRS Rating buttons */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                    {[
                      { rating: FsrsRating.Again, label: 'Quên' },
                      { rating: FsrsRating.Hard, label: 'Khó' },
                      { rating: FsrsRating.Good, label: 'Nhớ' },
                      { rating: FsrsRating.Easy, label: 'Dễ' },
                    ].map((btn) => (
                      <Button
                        key={btn.rating}
                        variant="outline"
                        disabled={submitting}
                        onClick={() => void handleReview(btn.rating)}
                        className="h-auto py-3 flex-col gap-0.5"
                      >
                        <span className="font-semibold">{btn.label}</span>
                        <span className="text-xs text-[var(--muted)] num">
                          {intervalPreviews?.[btn.rating] ?? '—'}
                        </span>
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {/* FSRS Card Telemetry */}
              {schedule && (
                <div className="border-t border-[var(--rule)] pt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-[var(--muted)]">
                  <div>
                    <span>Độ ổn định (Stability)</span>
                    <p className="num font-medium text-[var(--text)]">{schedule.stability.toFixed(2)} ngày</p>
                  </div>
                  <div>
                    <span>Độ khó (Difficulty)</span>
                    <p className="num font-medium text-[var(--text)]">{schedule.difficulty.toFixed(2)} / 10</p>
                  </div>
                  <div>
                    <span>Số lần lặp / Quên</span>
                    <p className="num font-medium text-[var(--text)]">
                      {schedule.reps} / {schedule.lapses}
                    </p>
                  </div>
                  <div>
                    <span>Lần ôn gần nhất</span>
                    <p className="text-[var(--text)]">{formatDateTimeVi(schedule.last_review_at)}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
