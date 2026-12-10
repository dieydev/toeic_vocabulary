import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthContext } from '@/features/auth/useAuth';
import { setSupabaseClientForTesting } from '@/lib/supabase/client';
import { DailyLearningPage } from '@/pages/learning/DailyLearningPage';
import { FlashcardsPage } from '@/pages/learning/FlashcardsPage';
import { QuizCenterPage } from '@/pages/quiz/QuizCenterPage';
import { SmartReviewPage } from '@/pages/learning/SmartReviewPage';
import type { Profile, UserSettings, VocabularyEntry } from '@/types/database';

function makeWord(id: string, word: string, meaning: string): VocabularyEntry {
  return {
    id,
    owner_id: 'user-a',
    is_system: false,
    word,
    normalized_word: word.toLowerCase(),
    ipa_us: '/tɛst/',
    ipa_uk: '/tɛst/',
    pronunciation_variants: [],
    part_of_speech: 'verb',
    meaning_vi: meaning,
    definition_en: `Definition of ${word}`,
    usage_notes: 'Used frequently in TOEIC Part 5.',
    grammar_structures: [],
    collocations: [],
    synonyms: [],
    antonyms: [],
    word_family: [],
    toeic_topic: 'Business',
    difficulty_level: 'intermediate',
    toeic_score_band: 650,
    common_mistakes: '',
    ai_cached: true,
    analyzed_at: '2026-12-01T00:00:00Z',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    word_meanings: [],
    word_examples: [
      {
        id: `ex-${id}`,
        vocabulary_id: id,
        meaning_id: null,
        example_en: `We need to ${word} the terms today.`,
        translation_vi: `Chúng ta cần ${meaning} các điều khoản hôm nay.`,
        toeic_part: 'Part 5',
        context_tag: 'Business',
        is_ai_generated: true,
      },
    ],
    user_word_progress: [],
    review_schedules: [],
  };
}

function renderWithAuth(
  ui: React.ReactElement,
  userId = 'user-a',
  signOutMock = vi.fn().mockResolvedValue(undefined),
) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const profile: Profile = {
    id: userId,
    email: `${userId}@toeic.vn`,
    full_name: `Learner ${userId}`,
    avatar_url: null,
    role: 'learner',
    current_level: 'intermediate',
    target_toeic_score: 750,
    exam_date: null,
    onboarding_completed: true,
    is_active: true,
    last_active_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  };

  const settings: UserSettings = {
    id: 'set-1',
    user_id: userId,
    daily_new_words_goal: 20,
    daily_review_limit: 80,
    preferred_accent: 'en-US',
    tts_speed: 1.0,
    auto_play_audio: true,
    theme: 'light',
    study_reminder_enabled: true,
    study_reminder_time: '20:00:00',
    fsrs_desired_retention: 0.9,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  };

  return render(
    <QueryClientProvider client={qc}>
      <AuthContext.Provider
        value={{
          session: null,
          user: { id: userId, email: `${userId}@toeic.vn` } as never,
          profile,
          settings,
          loading: false,
          isConfigured: true,
          refreshProfile: vi.fn().mockResolvedValue(undefined),
          signOut: signOutMock,
        }}
      >
        <MemoryRouter>{ui}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('Authenticated UI Learning, Flashcard, Quiz & Smart Review Flows (Mock Adapter)', () => {
  afterEach(() => {
    setSupabaseClientForTesting(null);
  });

  it('learns a word in Daily Learning, persists progress via RPC, and preserves isolation across accounts', async () => {
    const accountAWords = [
      makeWord('w-a1', 'negotiate', 'đàm phán'),
      makeWord('w-a2', 'reimburse', 'hoàn trả chi phí'),
    ];
    const accountBWords = [makeWord('w-b1', 'subsidiary', 'công ty con')];
    let currentOwner = 'user-a';

    const rpcMock = vi.fn().mockResolvedValue({ data: { status: 'learning' }, error: null });
    const mockClient = {
      from: () => ({
        select: () => ({
          order: () => ({
            limit: async () => ({
              data: currentOwner === 'user-a' ? accountAWords : accountBWords,
              error: null,
            }),
          }),
        }),
      }),
      rpc: rpcMock,
    } as unknown as SupabaseClient;

    setSupabaseClientForTesting(mockClient);

    const user = userEvent.setup();
    const { unmount } = renderWithAuth(<DailyLearningPage />, 'user-a');

    expect(await screen.findByRole('heading', { level: 3, name: 'negotiate' })).toBeInTheDocument();
    expect(screen.queryByText('subsidiary')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Đã học · Chuyển từ tiếp theo/i }));
    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith(
        'record_word_review',
        expect.objectContaining({ p_vocabulary_id: 'w-a1' }),
      );
    });
    expect(await screen.findByRole('heading', { level: 3, name: 'reimburse' })).toBeInTheDocument();

    // Simulate switching to Account B (logout -> login another user)
    unmount();
    currentOwner = 'user-b';
    renderWithAuth(<DailyLearningPage />, 'user-b');
    expect(await screen.findByRole('heading', { level: 3, name: 'subsidiary' })).toBeInTheDocument();
    expect(screen.queryByText('negotiate')).not.toBeInTheDocument();
  });

  it('flips Flashcard and records FSRS rating cleanly', async () => {
    const words = [makeWord('w-1', 'compliance', 'sự tuân thủ')];
    const rpcMock = vi.fn().mockResolvedValue({ data: { status: 'reviewing' }, error: null });

    const mockClient = {
      from: (table: string) => ({
        select: () => ({
          order: () =>
            table === 'vocabulary_collections'
              ? Promise.resolve({ data: [], error: null })
              : { limit: () => Promise.resolve({ data: words, error: null }) },
        }),
      }),
      rpc: rpcMock,
    } as unknown as SupabaseClient;

    setSupabaseClientForTesting(mockClient);

    const user = userEvent.setup();
    renderWithAuth(<FlashcardsPage />, 'user-a');

    const headings = await screen.findAllByRole('heading', { level: 2, name: 'compliance' });
    expect(headings.length).toBeGreaterThanOrEqual(1);
    await user.click(screen.getByRole('button', { name: /Lật thẻ Flashcard/i }));
    await user.click(screen.getByRole('button', { name: /3\. Nhớ/i }));

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith(
        'record_word_review',
        expect.objectContaining({ p_vocabulary_id: 'w-1', p_rating: 3 }),
      );
    });
  });

  it('completes a Quiz in QuizCenterPage and displays graded score & explanation', async () => {
    const mockClient = {
      from: (table: string) => ({
        select: () => ({
          order: () =>
            table === 'vocabulary_collections'
              ? Promise.resolve({ data: [], error: null })
              : { limit: () => Promise.resolve({ data: [], error: null }) },
        }),
      }),
      functions: {
        invoke: vi.fn().mockResolvedValue({
          data: {
            ok: true,
            quiz: {
              id: 'quiz-1',
              user_id: 'user-a',
              collection_id: null,
              title: 'Quiz TOEIC Test',
              quiz_type: 'multiple_choice',
              question_count: 1,
              time_limit_seconds: null,
              period_scope: 'custom',
              created_at: '2026-12-10T00:00:00Z',
            },
            questions: [
              {
                id: 'qq-1',
                quiz_id: 'quiz-1',
                vocabulary_id: 'w-1',
                question_order: 1,
                question_type: 'multiple_choice',
                prompt: 'Chọn nghĩa đúng của "negotiate":',
                audio_text: null,
                options: ['đàm phán', 'từ chối'],
                correct_answer: 'đàm phán',
                accepted_answers: ['đàm phán'],
                explanation: '"negotiate" nghĩa là đàm phán.',
                grading_rule: 'exact_case_insensitive',
              },
            ],
          },
          error: null,
        }),
      },
      rpc: vi.fn().mockResolvedValue({
        data: {
          attempt_id: 'att-1',
          score: 100,
          correct_count: 1,
          total_questions: 1,
          wrong_vocabulary_ids: [],
          results: [
            {
              question_id: 'qq-1',
              vocabulary_id: 'w-1',
              user_answer: 'đàm phán',
              correct_answer: 'đàm phán',
              is_correct: true,
              explanation: '"negotiate" nghĩa là đàm phán.',
            },
          ],
        },
        error: null,
      }),
    } as unknown as SupabaseClient;

    setSupabaseClientForTesting(mockClient);

    const user = userEvent.setup();
    renderWithAuth(<QuizCenterPage />, 'user-a');

    await user.click(screen.getByRole('button', { name: /Bắt đầu bài thi/i }));
    expect(await screen.findByText(/Chọn nghĩa đúng của "negotiate"/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'đàm phán' }));
    await user.click(screen.getByRole('button', { name: /Nộp bài & Chấm điểm/i }));

    expect(await screen.findByText('1/1 đúng (100%)')).toBeInTheDocument();
    expect(screen.getByText('"negotiate" nghĩa là đàm phán.')).toBeInTheDocument();
  });

  it('displays due words in SmartReviewPage and submits FSRS review interval', async () => {
    const dueVocab = makeWord('w-due', 'itinerary', 'lịch trình');
    const rpcMock = vi.fn().mockResolvedValue({ data: { status: 'reviewing' }, error: null });

    const mockClient = {
      from: (table: string) => {
        if (table === 'review_schedules') {
          return {
            select: () => ({
              lte: () => ({
                order: () => ({
                  limit: () => Promise.resolve({ data: [{ vocabulary_entries: dueVocab }], error: null }),
                }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            or: () => ({
              limit: () => Promise.resolve({ data: [], error: null }),
            }),
          }),
        };
      },
      rpc: rpcMock,
    } as unknown as SupabaseClient;

    setSupabaseClientForTesting(mockClient);

    const user = userEvent.setup();
    renderWithAuth(<SmartReviewPage />, 'user-a');

    expect(await screen.findByText('itinerary')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Hiển thị đáp án/i }));
    await user.click(screen.getByRole('button', { name: /Dễ/i }));

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith(
        'record_word_review',
        expect.objectContaining({ p_vocabulary_id: 'w-due', p_rating: 4 }),
      );
    });
  });
});
