import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import {
  createInitialFsrsCard,
  scheduleFsrsCard,
  type FsrsCard,
  type FsrsCardStateValue,
  type FsrsRatingValue,
} from '@/lib/fsrs';
import type { ReviewSchedule, StudyPlan, VocabularyEntry } from '@/types/database';

function scheduleToFsrsCard(schedule?: ReviewSchedule | null): FsrsCard {
  if (!schedule) return createInitialFsrsCard();
  return {
    state: schedule.fsrs_state as FsrsCardStateValue,
    stability: schedule.stability,
    difficulty: schedule.difficulty,
    elapsedDays: schedule.elapsed_days,
    scheduledDays: schedule.scheduled_days,
    reps: schedule.reps,
    lapses: schedule.lapses,
    lastReviewAt: schedule.last_review_at ? new Date(schedule.last_review_at) : null,
  };
}

export const learningService = {
  async getActiveStudyPlan(): Promise<StudyPlan | null> {
    if (!isSupabaseConfigured()) return null;
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('study_plans')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as StudyPlan | null) ?? null;
  },

  async listStudyPlans(): Promise<StudyPlan[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('study_plans')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as StudyPlan[];
  },

  async getDailyStudyQueue(dailyLimit = 20, collectionId?: string): Promise<VocabularyEntry[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();

    let allWords: VocabularyEntry[] = [];
    if (collectionId) {
      const { data, error } = await supabase
        .from('collection_words')
        .select('position, vocabulary_entries(*, word_meanings(*), word_examples(*), user_word_progress(*), review_schedules(*))')
        .eq('collection_id', collectionId)
        .order('position', { ascending: true })
        .limit(300);
      if (error) throw new Error(error.message);
      allWords = (data ?? [])
        .map((r) => (r as unknown as { vocabulary_entries: VocabularyEntry }).vocabulary_entries)
        .filter(Boolean);
    } else {
      const { data, error } = await supabase
        .from('vocabulary_entries')
        .select('*, word_meanings(*), word_examples(*), user_word_progress(*), review_schedules(*)')
        .order('created_at', { ascending: true })
        .limit(300);
      if (error) throw new Error(error.message);
      allWords = (data ?? []) as VocabularyEntry[];
    }

    const nowMs = Date.now();
    // Prioritize: 1) difficult/marked unknown, 2) due for review, 3) new unlearned words
    const prioritized = [...allWords].sort((a, b) => {
      const progA = a.user_word_progress?.[0];
      const progB = b.user_word_progress?.[0];
      const schedA = a.review_schedules?.[0];
      const schedB = b.review_schedules?.[0];

      const score = (prog: typeof progA, sched: typeof schedA) => {
        if (prog?.is_marked_unknown || prog?.status === 'difficult') return 0;
        if (sched && new Date(sched.next_review_at).getTime() <= nowMs) return 1;
        if (!prog || prog.status === 'new') return 2;
        if (prog.status === 'mastered') return 4;
        return 3;
      };
      return score(progA, schedA) - score(progB, schedB);
    });

    return prioritized.slice(0, dailyLimit);
  },

  async getDueReviewWords(limit = 50): Promise<VocabularyEntry[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const nowIso = new Date().toISOString();

    const { data: schedules, error } = await supabase
      .from('review_schedules')
      .select('vocabulary_id, next_review_at, vocabulary_entries(*, word_meanings(*), word_examples(*), user_word_progress(*), review_schedules(*))')
      .lte('next_review_at', nowIso)
      .order('next_review_at', { ascending: true })
      .limit(limit);

    if (error) throw new Error(error.message);

    const dueList = (schedules ?? [])
      .map((s) => (s as unknown as { vocabulary_entries: VocabularyEntry }).vocabulary_entries)
      .filter(Boolean);

    // Also include difficult / marked unknown words not yet scheduled
    const { data: weakRows } = await supabase
      .from('user_word_progress')
      .select('vocabulary_id, vocabulary_entries(*, word_meanings(*), word_examples(*), user_word_progress(*), review_schedules(*))')
      .or('status.eq.difficult,is_marked_unknown.eq.true')
      .limit(20);

    const seen = new Set(dueList.map((d) => d.id));
    for (const row of weakRows ?? []) {
      const vocab = (row as unknown as { vocabulary_entries: VocabularyEntry }).vocabulary_entries;
      if (vocab && !seen.has(vocab.id)) {
        dueList.push(vocab);
        seen.add(vocab.id);
      }
    }

    return dueList;
  },

  async submitFsrsReview(params: {
    vocabularyId: string;
    rating: FsrsRatingValue;
    currentSchedule?: ReviewSchedule | null;
    desiredRetention?: number;
    isNewLearn?: boolean;
    markedUnknown?: boolean;
    studyMinutes?: number;
  }) {
    const supabase = getSupabaseClient();
    const card = scheduleToFsrsCard(params.currentSchedule);
    const outcome = scheduleFsrsCard(
      card,
      params.rating,
      new Date(),
      params.desiredRetention ?? 0.9,
    );

    const { data, error } = await supabase.rpc('record_word_review', {
      p_vocabulary_id: params.vocabularyId,
      p_rating: params.rating,
      p_fsrs_state: outcome.card.state,
      p_stability: outcome.card.stability,
      p_difficulty: outcome.card.difficulty,
      p_elapsed_days: outcome.card.elapsedDays,
      p_scheduled_days: outcome.card.scheduledDays,
      p_next_review_at: outcome.nextReviewAt.toISOString(),
      p_is_new_learn: params.isNewLearn ?? false,
      p_marked_unknown: params.markedUnknown ?? false,
      p_study_minutes: params.studyMinutes ?? 1,
    });

    if (error) throw new Error(error.message);
    return { rpcResult: data, outcome };
  },
};
