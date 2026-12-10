import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { AiUsageLog, Profile, VocabularyEntry } from '@/types/database';

export const adminService = {
  async getOverviewStats() {
    if (!isSupabaseConfigured()) {
      return {
        totalUsers: 0,
        activeUsers: 0,
        totalSystemWords: 0,
        totalImportJobs: 0,
        totalAiCostUsd: 0,
        totalAiTokens: 0,
      };
    }
    const supabase = getSupabaseClient();
    const [usersRes, vocabRes, jobsRes, usageRes] = await Promise.all([
      supabase.from('profiles').select('id, is_active'),
      supabase.from('vocabulary_entries').select('id', { count: 'exact', head: true }).eq('is_system', true),
      supabase.from('import_jobs').select('id', { count: 'exact', head: true }),
      supabase.from('ai_usage_logs').select('total_tokens, estimated_cost_usd'),
    ]);

    const profiles = usersRes.data ?? [];
    const usageLogs = usageRes.data ?? [];

    return {
      totalUsers: profiles.length,
      activeUsers: profiles.filter((p) => p.is_active).length,
      totalSystemWords: vocabRes.count ?? 0,
      totalImportJobs: jobsRes.count ?? 0,
      totalAiCostUsd: usageLogs.reduce((acc, r) => acc + Number(r.estimated_cost_usd ?? 0), 0),
      totalAiTokens: usageLogs.reduce((acc, r) => acc + Number(r.total_tokens ?? 0), 0),
    };
  },

  async listProfiles(): Promise<Profile[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return (data ?? []) as Profile[];
  },

  async updateUserRoleOrStatus(userId: string, patch: { role?: 'learner' | 'admin'; is_active?: boolean }) {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('profiles').update(patch).eq('id', userId);
    if (error) throw new Error(error.message);
  },

  async listSystemVocabulary(): Promise<VocabularyEntry[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('vocabulary_entries')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    return (data ?? []) as VocabularyEntry[];
  },

  async createSystemWord(payload: {
    word: string;
    part_of_speech: string;
    ipa_us: string;
    ipa_uk: string;
    meaning_vi: string;
    definition_en: string;
    toeic_topic: string;
    difficulty_level: 'beginner' | 'intermediate' | 'upper_intermediate' | 'advanced';
  }) {
    const supabase = getSupabaseClient();
    const normalized = payload.word.trim().toLowerCase().replace(/\s+/g, ' ');
    const { data, error } = await supabase
      .from('vocabulary_entries')
      .insert({
        owner_id: null,
        is_system: true,
        word: payload.word.trim(),
        normalized_word: normalized,
        part_of_speech: payload.part_of_speech,
        ipa_us: payload.ipa_us,
        ipa_uk: payload.ipa_uk,
        meaning_vi: payload.meaning_vi,
        definition_en: payload.definition_en,
        toeic_topic: payload.toeic_topic,
        difficulty_level: payload.difficulty_level,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as VocabularyEntry;
  },

  async deleteVocabularyEntry(id: string) {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('vocabulary_entries').delete().eq('id', id);
    if (error) throw new Error(error.message);
  },

  async listAiUsageLogs(limit = 100): Promise<AiUsageLog[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('ai_usage_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []) as AiUsageLog[];
  },
};
