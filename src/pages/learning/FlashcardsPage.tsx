import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCw, Shuffle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/useAuth';
import { vocabularyService } from '@/services/vocabularyService';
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
import { Badge } from '@/components/ui/badge';
import { SelectNative } from '@/components/ui/alert';
import { Card, CardContent } from '@/components/ui/card';
import { cn, WORD_STATUS_LABELS } from '@/lib/utils';
import type { VocabularyEntry } from '@/types/database';

type FlashcardMode = 'en_vi' | 'vi_en' | 'listen_guess';

export function FlashcardsPage() {
  const { user, settings } = useAuth();
  const queryClient = useQueryClient();

  const [collectionId, setCollectionId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [mode, setMode] = useState<FlashcardMode>('en_vi');
  const [flipped, setFlipped] = useState(false);
  const [index, setIndex] = useState(0);
  const [shuffledOrder, setShuffledOrder] = useState<string[] | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data: collections = [] } = useQuery({
    queryKey: ['collections', user?.id],
    queryFn: () => vocabularyService.listCollections(),
    enabled: Boolean(user?.id),
  });

  const { data: rawWords = [], isLoading } = useQuery({
    queryKey: ['flashcards-words', user?.id, collectionId],
    queryFn: () =>
      vocabularyService.listVocabulary({
        collectionId: collectionId || undefined,
        limit: 300,
      }),
    enabled: Boolean(user?.id),
  });

  const deck = useMemo(() => {
    const filtered = rawWords.filter((w) => {
      if (statusFilter === 'all') return true;
      const st = w.user_word_progress?.[0]?.status ?? 'new';
      return st === statusFilter;
    });

    if (!shuffledOrder) return filtered;
    const map = new Map(filtered.map((w) => [w.id, w]));
    const ordered: VocabularyEntry[] = [];
    for (const id of shuffledOrder) {
      const item = map.get(id);
      if (item) ordered.push(item);
    }
    return ordered.length > 0 ? ordered : filtered;
  }, [rawWords, statusFilter, shuffledOrder]);

  const card = deck[index] ?? deck[0];

  const intervalPreviews = useMemo(() => {
    if (!card) return null;
    const sched = card.review_schedules?.[0];
    const fsrsCard = sched
      ? {
          state: sched.fsrs_state as FsrsCardStateValue,
          stability: sched.stability,
          difficulty: sched.difficulty,
          elapsedDays: sched.elapsed_days,
          scheduledDays: sched.scheduled_days,
          reps: sched.reps,
          lapses: sched.lapses,
          lastReviewAt: sched.last_review_at ? new Date(sched.last_review_at) : null,
        }
      : createInitialFsrsCard();

    return previewFsrsIntervals(fsrsCard, Number(settings?.fsrs_desired_retention ?? 0.9));
  }, [card, settings?.fsrs_desired_retention]);

  const handleRate = useCallback(
    async (rating: FsrsRatingValue) => {
      if (!card || submitting) return;
      setSubmitting(true);
      try {
        await learningService.submitFsrsReview({
          vocabularyId: card.id,
          rating,
          currentSchedule: card.review_schedules?.[0] ?? null,
          desiredRetention: Number(settings?.fsrs_desired_retention ?? 0.9),
          isNewLearn: !card.user_word_progress?.[0],
          markedUnknown: rating === FsrsRating.Again,
        });
        await queryClient.invalidateQueries({ queryKey: ['flashcards-words'] });
        await queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
        setFlipped(false);
        setIndex((prev) => (prev + 1 < deck.length ? prev + 1 : 0));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Không thể lưu đánh giá thẻ.');
      } finally {
        setSubmitting(false);
      }
    },
    [card, deck.length, queryClient, settings, submitting],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((v) => !v);
      } else if (flipped && ['1', '2', '3', '4'].includes(e.key)) {
        void handleRate(Number(e.key) as FsrsRatingValue);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flipped, handleRate]);

  const handleShuffle = () => {
    const ids = deck.map((d) => d.id);
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    }
    setShuffledOrder(ids);
    setIndex(0);
    setFlipped(false);
    toast.success('Đã xáo trộn bộ thẻ Flashcard.');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Flashcards thông minh</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Nhấn thẻ hoặc phím <kbd className="rounded border px-1.5 py-0.5 text-xs">Space</kbd> để
            lật · Phím <kbd className="rounded border px-1.5 py-0.5 text-xs">1–4</kbd> để chấm mức
            nhớ FSRS.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleShuffle} disabled={deck.length < 2}>
          <Shuffle className="h-4 w-4" />
          Xáo trộn ({deck.length})
        </Button>
      </div>

      {/* Controls */}
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectNative
          value={mode}
          onChange={(e) => {
            setMode(e.target.value as FlashcardMode);
            setFlipped(false);
          }}
          aria-label="Chế độ học Flashcard"
        >
          <option value="en_vi">Chế độ: Anh → Việt</option>
          <option value="vi_en">Chế độ: Việt → Anh</option>
          <option value="listen_guess">Chế độ: Nghe và đoán</option>
        </SelectNative>

        <SelectNative
          value={collectionId}
          onChange={(e) => {
            setCollectionId(e.target.value);
            setIndex(0);
            setFlipped(false);
          }}
          aria-label="Chọn bộ từ vựng"
        >
          <option value="">Tất cả bộ từ vựng</option>
          {collections.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title} ({c.word_count})
            </option>
          ))}
        </SelectNative>

        <SelectNative
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setIndex(0);
            setFlipped(false);
          }}
          aria-label="Lọc theo trạng thái từ"
        >
          <option value="all">Tất cả trạng thái</option>
          <option value="new">Từ mới</option>
          <option value="difficult">Cần ôn kỹ</option>
          <option value="learning">Đang học</option>
          <option value="reviewing">Đang ôn tập</option>
          <option value="mastered">Đã thuộc</option>
        </SelectNative>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="py-16 text-center text-sm text-[var(--muted)]">
            Đang tải bộ thẻ Flashcard...
          </CardContent>
        </Card>
      ) : !card ? (
        <Card>
          <CardContent className="py-14 text-center space-y-3">
            <p className="text-sm text-[var(--muted)]">Không có thẻ nào khớp bộ lọc hiện tại.</p>
            <Link to="/upload">
              <Button variant="accent" size="sm">
                Upload thêm từ vựng
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center justify-between text-xs text-[var(--muted)] num">
            <span>
              Thẻ {index + 1} / {deck.length}
            </span>
            <Badge variant="neutral">
              {WORD_STATUS_LABELS[card.user_word_progress?.[0]?.status ?? 'new']}
            </Badge>
          </div>

          {/* 3D Flip Card */}
          <div className="perspective-1000">
            <div
              role="button"
              tabIndex={0}
              aria-label="Lật thẻ Flashcard"
              onClick={() => setFlipped((v) => !v)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') setFlipped((v) => !v);
              }}
              className={cn(
                'relative min-h-[280px] w-full cursor-pointer transition-transform duration-500 preserve-3d',
                flipped && 'rotate-y-180',
              )}
            >
              {/* Front */}
              <div className="absolute inset-0 backface-hidden rounded-[var(--radius-sheet)] border border-[var(--border)] bg-[var(--surface)] p-8 flex flex-col items-center justify-center text-center space-y-4">
                {mode === 'en_vi' && (
                  <>
                    <Badge variant="accent">{card.part_of_speech}</Badge>
                    <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight">{card.word}</h2>
                    <p className="font-ipa text-sm text-[var(--muted)]">
                      {card.ipa_us || card.ipa_uk || 'Nhấn để xem nghĩa'}
                    </p>
                    <div onClick={(e) => e.stopPropagation()}>
                      <SpeakButton text={card.word} vocabularyId={card.id} label="Nghe từ" />
                    </div>
                  </>
                )}
                {mode === 'vi_en' && (
                  <>
                    <Badge variant="neutral">{card.part_of_speech}</Badge>
                    <h2 className="text-2xl sm:text-3xl font-semibold">{card.meaning_vi}</h2>
                    <p className="text-sm text-[var(--muted)]">{card.toeic_topic}</p>
                  </>
                )}
                {mode === 'listen_guess' && (
                  <>
                    <p className="text-sm text-[var(--muted)]">Nghe âm thanh và đoán từ + nghĩa</p>
                    <div onClick={(e) => e.stopPropagation()}>
                      <SpeakButton text={card.word} vocabularyId={card.id} label="Phát âm thanh" size="default" />
                    </div>
                  </>
                )}
                <span className="text-xs text-[var(--faint)] inline-flex items-center gap-1 pt-2">
                  <RotateCw className="h-3.5 w-3.5" />
                  Nhấn vào thẻ để xem đáp án
                </span>
              </div>

              {/* Back */}
              <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-[var(--radius-sheet)] border border-[var(--accent)]/40 bg-[var(--surface)] p-8 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-2xl font-semibold">{card.word}</h2>
                      <p className="font-ipa text-xs text-[var(--muted)]">
                        {card.ipa_us} · {card.part_of_speech}
                      </p>
                    </div>
                    <div onClick={(e) => e.stopPropagation()}>
                      <SpeakButton text={card.word} vocabularyId={card.id} label="Nghe" />
                    </div>
                  </div>
                  <p className="text-lg font-medium text-[var(--accent)]">{card.meaning_vi}</p>
                  {card.definition_en && (
                    <p className="text-sm text-[var(--muted)]">{card.definition_en}</p>
                  )}
                  {card.word_examples?.[0] && (
                    <div className="rounded-md bg-[var(--raised)] p-3 text-xs space-y-1">
                      <p className="font-medium">{card.word_examples[0].example_en}</p>
                      <p className="text-[var(--muted)]">{card.word_examples[0].translation_vi}</p>
                    </div>
                  )}
                </div>
                <p className="text-xs text-[var(--faint)]">
                  Đánh giá mức độ nhớ bên dưới để cập nhật lịch ôn FSRS
                </p>
              </div>
            </div>
          </div>

          {/* FSRS 4-level evaluation */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { rating: FsrsRating.Again, label: '1. Quên', cls: 'border-[var(--negative)]/40 hover:bg-[var(--pill-negative-bg)]' },
              { rating: FsrsRating.Hard, label: '2. Khó', cls: 'border-[var(--warning)]/40 hover:bg-[var(--pill-warning-bg)]' },
              { rating: FsrsRating.Good, label: '3. Nhớ', cls: 'border-[var(--accent)]/40 hover:bg-[var(--accent-soft)]' },
              { rating: FsrsRating.Easy, label: '4. Dễ', cls: 'border-[var(--positive)]/40 hover:bg-[var(--pill-positive-bg)]' },
            ].map((btn) => (
              <Button
                key={btn.rating}
                variant="outline"
                disabled={submitting}
                onClick={() => void handleRate(btn.rating)}
                className={cn('h-auto py-3 flex-col gap-0.5', btn.cls)}
              >
                <span className="font-semibold text-sm">{btn.label}</span>
                <span className="text-xs text-[var(--muted)] num">
                  {intervalPreviews?.[btn.rating] ?? '—'}
                </span>
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
