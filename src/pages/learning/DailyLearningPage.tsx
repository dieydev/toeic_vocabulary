import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, HelpCircle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/useAuth';
import { learningService } from '@/services/learningService';
import { FsrsRating } from '@/lib/fsrs';
import { SpeakButton } from '@/components/vocabulary/SpeakButton';
import { PronunciationRecorder } from '@/components/pronunciation/PronunciationRecorder';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress, Skeleton } from '@/components/ui/progress';
import { useAppStore } from '@/stores/appStore';

export function DailyLearningPage() {
  const { user, settings } = useAuth();
  const [searchParams] = useSearchParams();
  const collectionId = searchParams.get('collectionId') || undefined;
  const queryClient = useQueryClient();
  const preferredAccent = useAppStore((s) => s.preferredAccent);

  const dailyGoal = settings?.daily_new_words_goal ?? 20;
  const [currentIndex, setCurrentIndex] = useState(0);
  const [saving, setSaving] = useState(false);

  const { data: queue = [], isLoading } = useQuery({
    queryKey: ['daily-study-queue', user?.id, dailyGoal, collectionId],
    queryFn: () => learningService.getDailyStudyQueue(dailyGoal, collectionId),
    enabled: Boolean(user?.id),
  });

  const currentWord = queue[currentIndex];
  const progressPercent = queue.length > 0 ? ((currentIndex + 1) / queue.length) * 100 : 0;

  const handleRecordWord = async (markedUnknown: boolean) => {
    if (!currentWord) return;
    setSaving(true);
    try {
      await learningService.submitFsrsReview({
        vocabularyId: currentWord.id,
        rating: markedUnknown ? FsrsRating.Again : FsrsRating.Good,
        currentSchedule: currentWord.review_schedules?.[0] ?? null,
        desiredRetention: Number(settings?.fsrs_desired_retention ?? 0.9),
        isNewLearn: !currentWord.user_word_progress?.[0],
        markedUnknown,
        studyMinutes: 1,
      });

      await queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      if (currentIndex + 1 < queue.length) {
        setCurrentIndex((i) => i + 1);
      } else {
        toast.success('Bạn đã hoàn thành toàn bộ danh sách từ hôm nay.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu tiến độ học.');
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-4xl">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (queue.length === 0) {
    return (
      <div className="max-w-3xl space-y-4">
        <h1 className="text-2xl font-semibold">Học từ vựng hằng ngày</h1>
        <Card>
          <CardContent className="py-10 text-center space-y-3">
            <p className="text-sm text-[var(--muted)]">
              Chưa có từ vựng nào trong lộ trình hôm nay. Hãy tải lên bộ 1.250 từ TOEIC để hệ
              thống chia lịch học theo ngày.
            </p>
            <Link to="/upload">
              <Button variant="accent">Upload tài liệu từ vựng</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!currentWord) {
    return (
      <div className="max-w-3xl space-y-4">
        <h1 className="text-2xl font-semibold">Hoàn thành mục tiêu hôm nay</h1>
        <Card>
          <CardContent className="py-10 text-center space-y-3">
            <CheckCircle2 className="h-10 w-10 text-[var(--positive)] mx-auto" />
            <p className="text-base font-medium">
              Bạn đã học xong {queue.length} từ trong phiên hôm nay.
            </p>
            <div className="flex justify-center gap-2">
              <Button variant="outline" onClick={() => setCurrentIndex(0)}>
                Học lại từ đầu
              </Button>
              <Link to="/quiz">
                <Button variant="accent">Làm bài Quiz củng cố</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const primaryExample = currentWord.word_examples?.[0];

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Học từ vựng hằng ngày</h1>
          <p className="text-sm text-[var(--muted)] mt-0.5 num">
            Từ {currentIndex + 1} / {queue.length} · Mục tiêu {dailyGoal} từ/ngày
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to={`/vocabulary/${currentWord.id}`}>
            <Button variant="outline" size="sm">
              Chi tiết chuyên sâu
            </Button>
          </Link>
        </div>
      </div>

      <Progress value={progressPercent} label="Tiến độ bài học hôm nay" />

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <CardTitle className="text-3xl">{currentWord.word}</CardTitle>
                <Badge variant="accent">{currentWord.part_of_speech}</Badge>
                <Badge variant="neutral">{currentWord.toeic_topic}</Badge>
              </div>
              <CardDescription className="font-ipa mt-1.5">
                US: {currentWord.ipa_us || '—'} · UK: {currentWord.ipa_uk || '—'}
              </CardDescription>
            </div>

            <div className="flex flex-wrap gap-2">
              <SpeakButton
                text={currentWord.word}
                vocabularyId={currentWord.id}
                partOfSpeech={currentWord.part_of_speech}
                accent="en-US"
                label="Nghe US"
                allowLoop
              />
              <SpeakButton
                text={currentWord.word}
                vocabularyId={currentWord.id}
                partOfSpeech={currentWord.part_of_speech}
                accent="en-GB"
                label="Nghe UK"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="rounded-md bg-[var(--raised)] p-4 space-y-2">
            <p className="text-xs font-medium text-[var(--muted)]">Nghĩa tiếng Việt</p>
            <p className="text-lg font-semibold">{currentWord.meaning_vi}</p>
            {currentWord.definition_en && (
              <p className="text-sm text-[var(--muted)]">{currentWord.definition_en}</p>
            )}
          </div>

          {currentWord.usage_notes && (
            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--muted)]">Cách dùng &amp; Ngữ pháp</p>
              <p className="text-sm">{currentWord.usage_notes}</p>
            </div>
          )}

          {primaryExample && (
            <div className="rounded-md border border-[var(--border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[var(--muted)] mb-1">
                  Ví dụ {primaryExample.toeic_part}
                </p>
                <p className="text-sm font-medium">{primaryExample.example_en}</p>
                <p className="text-xs text-[var(--muted)] mt-0.5">{primaryExample.translation_vi}</p>
              </div>
              <SpeakButton text={primaryExample.example_en} vocabularyId={currentWord.id} label="Nghe câu" />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--rule)]">
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => void handleRecordWord(true)}
            >
              <HelpCircle className="h-4 w-4 text-[var(--warning)]" />
              Đánh dấu chưa thuộc (Ôn lại sớm)
            </Button>

            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              >
                Từ trước
              </Button>
              <Button
                variant="accent"
                disabled={saving}
                onClick={() => void handleRecordWord(false)}
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
                Đã học · Chuyển từ tiếp theo
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <PronunciationRecorder
        referenceText={currentWord.word}
        vocabularyId={currentWord.id}
        accent={preferredAccent}
      />
    </div>
  );
}
