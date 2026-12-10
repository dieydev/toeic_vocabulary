import { describe, expect, it } from 'vitest';
import {
  computeRetrievability,
  createInitialFsrsCard,
  FsrsCardState,
  FsrsRating,
  previewFsrsIntervals,
  scheduleFsrsCard,
} from '@/lib/fsrs';

describe('FSRS Spaced Repetition Engine', () => {
  it('initializes new card with default state and schedules Good/Easy further than Again/Hard', () => {
    const initial = createInitialFsrsCard();
    const now = new Date('2026-12-01T08:00:00Z');

    const again = scheduleFsrsCard(initial, FsrsRating.Again, now);
    const hard = scheduleFsrsCard(initial, FsrsRating.Hard, now);
    const good = scheduleFsrsCard(initial, FsrsRating.Good, now);
    const easy = scheduleFsrsCard(initial, FsrsRating.Easy, now);

    expect(again.intervalDays).toBe(0);
    expect(again.card.lapses).toBe(1);
    expect(hard.intervalDays).toBe(1);
    expect(good.intervalDays).toBeGreaterThanOrEqual(2);
    expect(easy.intervalDays).toBeGreaterThan(good.intervalDays);
    expect(good.card.state).toBe(FsrsCardState.Review);
  });

  it('increases stability across consecutive successful reviews and resets to Relearning on lapse', () => {
    const day0 = new Date('2026-12-01T08:00:00Z');
    const step1 = scheduleFsrsCard(createInitialFsrsCard(), FsrsRating.Good, day0);

    const day3 = new Date(day0.getTime() + step1.intervalDays * 86_400_000);
    const step2 = scheduleFsrsCard(step1.card, FsrsRating.Good, day3);

    expect(step2.card.stability).toBeGreaterThan(step1.card.stability);
    expect(step2.intervalDays).toBeGreaterThanOrEqual(step1.intervalDays);

    const dayFuture = new Date(day3.getTime() + step2.intervalDays * 86_400_000);
    const lapse = scheduleFsrsCard(step2.card, FsrsRating.Again, dayFuture);

    expect(lapse.card.state).toBe(FsrsCardState.Relearning);
    expect(lapse.card.lapses).toBe(1);
    expect(lapse.intervalDays).toBe(0);
  });

  it('computes retrievability decay over elapsed days and renders Vietnamese interval labels', () => {
    const r0 = computeRetrievability(0, 10);
    const r10 = computeRetrievability(10, 10);
    const r30 = computeRetrievability(30, 10);

    expect(r0).toBeCloseTo(1, 4);
    expect(r10).toBeCloseTo(0.9, 2);
    expect(r30).toBeLessThan(r10);

    const previews = previewFsrsIntervals(createInitialFsrsCard());
    expect(previews[FsrsRating.Again]).toBe('10 phút');
    expect(previews[FsrsRating.Hard]).toBe('1 ngày');
  });
});
