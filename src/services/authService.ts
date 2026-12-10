import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { Profile, UserSettings } from '@/types/database';
import type { OnboardingFormValues, ProfileSettingsFormValues } from '@/schemas/auth';

function ensureConfigured() {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Hệ thống chưa được cấu hình Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY). Vui lòng cấu hình tệp .env.local trước khi đăng nhập.',
    );
  }
}

export const authService = {
  async signIn(email: string, password: string) {
    ensureConfigured();
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    return data;
  },

  async signUp(email: string, password: string, fullName: string) {
    ensureConfigured();
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async sendPasswordReset(email: string) {
    ensureConfigured();
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    });
    if (error) throw new Error(error.message);
  },

  async signOut() {
    if (!isSupabaseConfigured()) return;
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
  },

  async fetchProfileAndSettings(userId: string): Promise<{
    profile: Profile | null;
    settings: UserSettings | null;
  }> {
    if (!isSupabaseConfigured()) {
      return { profile: null, settings: null };
    }
    const supabase = getSupabaseClient();
    const [profileRes, settingsRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
    ]);

    if (profileRes.error) throw new Error(profileRes.error.message);
    if (settingsRes.error) throw new Error(settingsRes.error.message);

    return {
      profile: profileRes.data as Profile | null,
      settings: settingsRes.data as UserSettings | null,
    };
  },

  async completeOnboarding(userId: string, values: OnboardingFormValues) {
    ensureConfigured();
    const supabase = getSupabaseClient();
    const [{ error: pErr }, { error: sErr }] = await Promise.all([
      supabase
        .from('profiles')
        .update({
          full_name: values.fullName,
          current_level: values.currentLevel,
          target_toeic_score: values.targetToeicScore,
          exam_date: values.examDate || null,
          onboarding_completed: true,
          last_active_at: new Date().toISOString(),
        })
        .eq('id', userId),
      supabase
        .from('user_settings')
        .update({
          daily_new_words_goal: values.dailyNewWordsGoal,
          preferred_accent: values.preferredAccent,
        })
        .eq('user_id', userId),
    ]);

    if (pErr) throw new Error(pErr.message);
    if (sErr) throw new Error(sErr.message);
  },

  async updateProfileAndSettings(userId: string, values: ProfileSettingsFormValues) {
    ensureConfigured();
    const supabase = getSupabaseClient();
    const [{ error: pErr }, { error: sErr }] = await Promise.all([
      supabase
        .from('profiles')
        .update({
          full_name: values.fullName,
          current_level: values.currentLevel,
          target_toeic_score: values.targetToeicScore,
          exam_date: values.examDate || null,
        })
        .eq('id', userId),
      supabase
        .from('user_settings')
        .update({
          daily_new_words_goal: values.dailyNewWordsGoal,
          daily_review_limit: values.dailyReviewLimit,
          preferred_accent: values.preferredAccent,
          tts_speed: values.ttsSpeed,
          auto_play_audio: values.autoPlayAudio,
          study_reminder_enabled: values.studyReminderEnabled,
          study_reminder_time: values.studyReminderTime,
          fsrs_desired_retention: values.fsrsDesiredRetention,
        })
        .eq('user_id', userId),
    ]);

    if (pErr) throw new Error(pErr.message);
    if (sErr) throw new Error(sErr.message);
  },

  async purgePersonalLearningData(userId: string) {
    ensureConfigured();
    const supabase = getSupabaseClient();

    // Remove user's private recordings from storage first
    const { data: recordings } = await supabase
      .from('audio_recordings')
      .select('storage_path')
      .eq('user_id', userId);
    const recPaths = (recordings ?? []).map((r) => r.storage_path).filter(Boolean);
    if (recPaths.length > 0) {
      await supabase.storage.from('user-recordings').remove(recPaths);
    }

    const { data: docs } = await supabase
      .from('uploaded_documents')
      .select('storage_path')
      .eq('user_id', userId);
    const docPaths = (docs ?? []).map((d) => d.storage_path).filter(Boolean);
    if (docPaths.length > 0) {
      await supabase.storage.from('documents').remove(docPaths);
    }

    await Promise.all([
      supabase.from('user_word_progress').delete().eq('user_id', userId),
      supabase.from('review_schedules').delete().eq('user_id', userId),
      supabase.from('study_sessions').delete().eq('user_id', userId),
      supabase.from('study_plans').delete().eq('user_id', userId),
      supabase.from('quiz_attempts').delete().eq('user_id', userId),
      supabase.from('quizzes').delete().eq('user_id', userId),
      supabase.from('pronunciation_attempts').delete().eq('user_id', userId),
      supabase.from('audio_recordings').delete().eq('user_id', userId),
      supabase.from('user_notes').delete().eq('user_id', userId),
      supabase.from('user_favorites').delete().eq('user_id', userId),
      supabase.from('ai_tutor_threads').delete().eq('user_id', userId),
      supabase.from('import_jobs').delete().eq('user_id', userId),
      supabase.from('uploaded_documents').delete().eq('user_id', userId),
      supabase.from('vocabulary_collections').delete().eq('user_id', userId),
      supabase.from('vocabulary_entries').delete().eq('owner_id', userId),
    ]);
  },
};
