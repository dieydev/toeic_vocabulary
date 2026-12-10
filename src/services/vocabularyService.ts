import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type {
  UserFavorite,
  UserNote,
  VocabularyCollection,
  VocabularyEntry,
} from '@/types/database';

export const vocabularyService = {
  async listCollections(): Promise<VocabularyCollection[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('vocabulary_collections')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as VocabularyCollection[];
  },

  async createCollection(payload: {
    userId: string;
    title: string;
    description?: string;
    category?: string;
    targetLevel?: string;
  }): Promise<VocabularyCollection> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('vocabulary_collections')
      .insert({
        user_id: payload.userId,
        title: payload.title,
        description: payload.description ?? '',
        category: payload.category ?? 'TOEIC General',
        target_level: payload.targetLevel ?? '600+',
        source_type: 'manual',
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as VocabularyCollection;
  },

  async deleteCollection(collectionId: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('vocabulary_collections')
      .delete()
      .eq('id', collectionId);
    if (error) throw new Error(error.message);
  },

  async listVocabulary(filters?: {
    collectionId?: string;
    search?: string;
    topic?: string;
    difficulty?: string;
    limit?: number;
  }): Promise<VocabularyEntry[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();

    if (filters?.collectionId) {
      const { data, error } = await supabase
        .from('collection_words')
        .select(
          'position, scheduled_day_number, vocabulary_entries(*, word_meanings(*), word_examples(*), user_word_progress(*), review_schedules(*))',
        )
        .eq('collection_id', filters.collectionId)
        .order('position', { ascending: true })
        .limit(filters.limit ?? 500);
      if (error) throw new Error(error.message);

      let list = (data ?? [])
        .map((row) => (row as unknown as { vocabulary_entries: VocabularyEntry }).vocabulary_entries)
        .filter(Boolean);

      if (filters.search?.trim()) {
        const q = filters.search.trim().toLowerCase();
        list = list.filter(
          (v) =>
            v.word.toLowerCase().includes(q) ||
            v.meaning_vi.toLowerCase().includes(q) ||
            v.toeic_topic.toLowerCase().includes(q),
        );
      }
      if (filters.topic && filters.topic !== 'all') {
        list = list.filter((v) => v.toeic_topic === filters.topic);
      }
      if (filters.difficulty && filters.difficulty !== 'all') {
        list = list.filter((v) => v.difficulty_level === filters.difficulty);
      }
      return list;
    }

    let query = supabase
      .from('vocabulary_entries')
      .select('*, word_meanings(*), word_examples(*), user_word_progress(*), review_schedules(*)')
      .order('created_at', { ascending: false })
      .limit(filters?.limit ?? 300);

    if (filters?.search?.trim()) {
      const q = filters.search.trim();
      query = query.or(`word.ilike.%${q}%,meaning_vi.ilike.%${q}%`);
    }
    if (filters?.topic && filters.topic !== 'all') {
      query = query.eq('toeic_topic', filters.topic);
    }
    if (filters?.difficulty && filters.difficulty !== 'all') {
      query = query.eq('difficulty_level', filters.difficulty);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []) as VocabularyEntry[];
  },

  async getVocabularyDetail(vocabularyId: string): Promise<{
    entry: VocabularyEntry;
    note: UserNote | null;
    isFavorite: boolean;
  }> {
    const supabase = getSupabaseClient();
    const [entryRes, noteRes, favRes] = await Promise.all([
      supabase
        .from('vocabulary_entries')
        .select('*, word_meanings(*), word_examples(*), user_word_progress(*), review_schedules(*)')
        .eq('id', vocabularyId)
        .single(),
      supabase.from('user_notes').select('*').eq('vocabulary_id', vocabularyId).maybeSingle(),
      supabase.from('user_favorites').select('id').eq('vocabulary_id', vocabularyId).maybeSingle(),
    ]);

    if (entryRes.error || !entryRes.data) {
      throw new Error(entryRes.error?.message ?? 'Không tìm thấy từ vựng.');
    }

    return {
      entry: entryRes.data as VocabularyEntry,
      note: (noteRes.data as UserNote | null) ?? null,
      isFavorite: Boolean(favRes.data),
    };
  },

  async saveUserNote(userId: string, vocabularyId: string, content: string): Promise<UserNote> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('user_notes')
      .upsert(
        { user_id: userId, vocabulary_id: vocabularyId, note_content: content },
        { onConflict: 'user_id,vocabulary_id' },
      )
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as UserNote;
  },

  async listFavorites(): Promise<UserFavorite[]> {
    if (!isSupabaseConfigured()) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('user_favorites')
      .select('*, vocabulary_entries(*, word_meanings(*), word_examples(*), user_word_progress(*))')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as UserFavorite[];
  },

  async toggleFavorite(userId: string, vocabularyId: string, currentlyFavorite: boolean): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (currentlyFavorite) {
      const { error } = await supabase
        .from('user_favorites')
        .delete()
        .eq('user_id', userId)
        .eq('vocabulary_id', vocabularyId);
      if (error) throw new Error(error.message);
      return false;
    }
    const { error } = await supabase
      .from('user_favorites')
      .insert({ user_id: userId, vocabulary_id: vocabularyId });
    if (error) throw new Error(error.message);
    return true;
  },

  async generateMoreExamples(vocabularyId: string, count = 2, toeicPart?: string) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('generate-examples', {
      body: { vocabulary_id: vocabularyId, count, toeic_part: toeicPart },
    });
    if (error) throw new Error(error.message);
    if (data && data.ok === false) throw new Error(data.error?.message || 'Không thể tạo ví dụ mới.');
    return data;
  },
};
