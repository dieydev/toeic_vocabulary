import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { Quiz, QuizAttempt, QuizQuestion, QuizType } from '@/types/database';

export const quizService = {
  async generateQuiz(params: {
    collectionId?: string;
    quizType: QuizType;
    questionCount: number;
    periodScope?: 'custom' | 'daily' | 'weekly';
    title?: string;
    useAi?: boolean;
  }): Promise<{ quiz: Quiz; questions: QuizQuestion[] }> {
    if (!isSupabaseConfigured()) {
      throw new Error('Chưa cấu hình Supabase. Không thể tạo bài kiểm tra.');
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('generate-quiz', {
      body: {
        collection_id: params.collectionId || undefined,
        quiz_type: params.quizType,
        question_count: params.questionCount,
        period_scope: params.periodScope ?? 'custom',
        title: params.title,
        use_ai: params.useAi ?? true,
      },
    });
    if (error) throw new Error(error.message);
    if (!data?.ok) throw new Error(data?.error?.message || 'Không thể tạo bài quiz.');
    return {
      quiz: data.quiz as Quiz,
      questions: (data.questions ?? []) as QuizQuestion[],
    };
  },

  async submitQuizAttempt(params: {
    quizId: string;
    answers: Array<{ question_id: string; answer: string }>;
    durationSeconds: number;
  }) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('complete_quiz_attempt', {
      p_quiz_id: params.quizId,
      p_answers: params.answers,
      p_duration_seconds: params.durationSeconds,
    });
    if (error) throw new Error(error.message);
    return data as {
      attempt_id: string;
      score: number;
      correct_count: number;
      total_questions: number;
      wrong_vocabulary_ids: string[];
      results: Array<{
        question_id: string;
        vocabulary_id: string | null;
        user_answer: string;
        correct_answer: string;
        is_correct: boolean;
        explanation: string;
      }>;
    };
  },

  async listQuizAttempts(): Promise<Array<QuizAttempt & { quizzes?: { title: string; quiz_type: QuizType; period_scope: string } }>> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('quiz_attempts')
      .select('*, quizzes(title, quiz_type, period_scope)')
      .order('completed_at', { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return (data ?? []) as Array<QuizAttempt & { quizzes?: { title: string; quiz_type: QuizType; period_scope: string } }>;
  },
};
