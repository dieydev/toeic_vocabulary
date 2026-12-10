import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { DashboardMetrics, NotificationItem, StudySession } from '@/types/database';

export const analyticsService = {
  async getDashboardMetrics(days = 30): Promise<DashboardMetrics> {
    if (!isSupabaseConfigured()) {
      return {
        total_words: 0,
        learned_words: 0,
        mastered_words: 0,
        due_reviews: 0,
        study_days: 0,
        streak: 0,
        avg_quiz_score: null,
        avg_pronunciation_score: null,
        daily_goal: 20,
        estimated_days_remaining: 0,
        daily_series: [],
        topic_breakdown: [],
      };
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('get_user_dashboard_metrics', { p_days: days });
    if (error) throw new Error(error.message);
    return data as DashboardMetrics;
  },

  async getStudySessions(startDate: string, endDate: string): Promise<StudySession[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('study_sessions')
      .select('*')
      .gte('study_date', startDate)
      .lte('study_date', endDate)
      .order('study_date', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as StudySession[];
  },

  async listNotifications(): Promise<NotificationItem[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) throw new Error(error.message);
    return (data ?? []) as NotificationItem[];
  },

  async markNotificationRead(id: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id);
    if (error) throw new Error(error.message);
  },
};
