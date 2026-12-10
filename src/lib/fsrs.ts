/**
 * FSRS (Free Spaced Repetition Scheduler) v4.5/v5 deterministic TypeScript implementation.
 * Supports ratings: 1 (Quên / Again), 2 (Khó / Hard), 3 (Nhớ / Good), 4 (Dễ / Easy).
 */

export const FsrsRating = {
  Again: 1,
  Hard: 2,
  Good: 3,
  Easy: 4,
} as const;

export type FsrsRatingValue = (typeof FsrsRating)[keyof typeof FsrsRating];

export const FsrsCardState = {
  New: 0,
  Learning: 1,
  Review: 2,
  Relearning: 3,
} as const;

export type FsrsCardStateValue = (typeof FsrsCardState)[keyof typeof FsrsCardState];

export interface FsrsCard {
  state: FsrsCardStateValue;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  lastReviewAt: Date | null;
}

export interface FsrsScheduleOutcome {
  card: FsrsCard;
  nextReviewAt: Date;
  intervalDays: number;
  retrievability: number;
}

// Standard FSRS-4.5 default weights
const W = [
  0.4072, 1.1829, 3.1262, 15.4722, 7.2102, 0.5316, 1.0651, 0.0234, 1.616, 0.1544,
  1.0824, 1.9813, 0.0953, 0.2975, 2.2042, 0.2407, 2.9466, 0.5034, 0.6567,
] as const;

const w = (i: number): number => W[i] ?? 1.0;

const DECAY = -0.5;
const FACTOR = 19 / 81; // Ensures R(S, S) = 0.9

export function createInitialFsrsCard(): FsrsCard {
  return {
    state: FsrsCardState.New,
    stability: 0,
    difficulty: 5.0,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    lastReviewAt: null,
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function computeRetrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  return Math.pow(1 + FACTOR * (Math.max(0, elapsedDays) / stability), DECAY);
}

function nextInterval(stability: number, desiredRetention = 0.9, maximumInterval = 365): number {
  const raw = (stability / FACTOR) * (Math.pow(desiredRetention, 1 / DECAY) - 1);
  return clamp(Math.round(raw), 1, maximumInterval);
}

function initStability(rating: FsrsRatingValue): number {
  return Math.max(0.1, w(rating - 1));
}

function initDifficulty(rating: FsrsRatingValue): number {
  return clamp(w(4) - Math.exp(w(5) * (rating - 1)) + 1, 1, 10);
}

function nextDifficulty(d: number, rating: FsrsRatingValue): number {
  const nextD = d - w(6) * (rating - 3);
  const meanReverted = w(7) * initDifficulty(FsrsRating.Good) + (1 - w(7)) * nextD;
  return clamp(meanReverted, 1, 10);
}

function nextRecallStability(
  d: number,
  s: number,
  r: number,
  rating: FsrsRatingValue,
): number {
  const hardPenalty = rating === FsrsRating.Hard ? w(15) : 1;
  const easyBonus = rating === FsrsRating.Easy ? w(16) : 1;
  return (
    s *
    (1 +
      Math.exp(w(8)) *
        (11 - d) *
        Math.pow(s, -w(9)) *
        (Math.exp((1 - r) * w(10)) - 1) *
        hardPenalty *
        easyBonus)
  );
}

function nextForgetStability(d: number, s: number, r: number): number {
  return clamp(
    w(11) * Math.pow(d, -w(12)) * (Math.pow(s + 1, w(13)) - 1) * Math.exp((1 - r) * w(14)),
    0.1,
    s,
  );
}

export function scheduleFsrsCard(
  current: FsrsCard,
  rating: FsrsRatingValue,
  now: Date = new Date(),
  desiredRetention = 0.9,
): FsrsScheduleOutcome {
  const elapsedDays = current.lastReviewAt
    ? Math.max(0, Math.floor((now.getTime() - current.lastReviewAt.getTime()) / 86_400_000))
    : 0;

  let nextStability = current.stability;
  let nextDiff = current.difficulty;
  let nextState: FsrsCardStateValue = current.state;
  let lapses = current.lapses;
  let intervalDays = 1;

  if (current.state === FsrsCardState.New || current.reps === 0) {
    nextStability = initStability(rating);
    nextDiff = initDifficulty(rating);
    if (rating === FsrsRating.Again) {
      nextState = FsrsCardState.Learning;
      intervalDays = 0;
      lapses += 1;
    } else if (rating === FsrsRating.Hard) {
      nextState = FsrsCardState.Learning;
      intervalDays = 1;
    } else if (rating === FsrsRating.Good) {
      nextState = FsrsCardState.Review;
      intervalDays = Math.max(1, nextInterval(nextStability, desiredRetention));
    } else {
      nextState = FsrsCardState.Review;
      intervalDays = Math.max(4, nextInterval(nextStability, desiredRetention));
    }
  } else {
    const r = computeRetrievability(elapsedDays, current.stability);
    nextDiff = nextDifficulty(current.difficulty, rating);

    if (rating === FsrsRating.Again) {
      nextStability = nextForgetStability(nextDiff, current.stability, r);
      nextState = FsrsCardState.Relearning;
      intervalDays = 0;
      lapses += 1;
    } else {
      nextStability = nextRecallStability(nextDiff, current.stability, r, rating);
      nextState = FsrsCardState.Review;
      const computed = nextInterval(nextStability, desiredRetention);
      intervalDays =
        rating === FsrsRating.Hard
          ? Math.max(1, Math.min(computed, current.scheduledDays > 0 ? current.scheduledDays + 1 : computed))
          : computed;
    }
  }

  const nextReviewAt = new Date(now.getTime());
  if (intervalDays === 0) {
    // Immediate short relearning delay (10 minutes)
    nextReviewAt.setMinutes(nextReviewAt.getMinutes() + 10);
  } else {
    nextReviewAt.setDate(nextReviewAt.getDate() + intervalDays);
  }

  const updatedCard: FsrsCard = {
    state: nextState,
    stability: Number(nextStability.toFixed(4)),
    difficulty: Number(nextDiff.toFixed(4)),
    elapsedDays,
    scheduledDays: intervalDays,
    reps: current.reps + 1,
    lapses,
    lastReviewAt: now,
  };

  return {
    card: updatedCard,
    nextReviewAt,
    intervalDays,
    retrievability: current.stability > 0 ? computeRetrievability(elapsedDays, current.stability) : 1,
  };
}

export function previewFsrsIntervals(
  card: FsrsCard,
  desiredRetention = 0.9,
): Record<FsrsRatingValue, string> {
  const format = (days: number) => {
    if (days <= 0) return '10 phút';
    if (days === 1) return '1 ngày';
    if (days < 30) return `${days} ngày`;
    const months = Math.round(days / 30);
    return `${months} tháng`;
  };

  const now = new Date();
  return {
    [FsrsRating.Again]: format(scheduleFsrsCard(card, FsrsRating.Again, now, desiredRetention).intervalDays),
    [FsrsRating.Hard]: format(scheduleFsrsCard(card, FsrsRating.Hard, now, desiredRetention).intervalDays),
    [FsrsRating.Good]: format(scheduleFsrsCard(card, FsrsRating.Good, now, desiredRetention).intervalDays),
    [FsrsRating.Easy]: format(scheduleFsrsCard(card, FsrsRating.Easy, now, desiredRetention).intervalDays),
  };
}
