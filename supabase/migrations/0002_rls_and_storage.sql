-- ==============================================================================
-- 0002_rls_and_storage.sql
-- Row Level Security Policies & Private Storage Buckets
-- ==============================================================================

-- Helper: check if current authenticated user is an active admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND is_active = true
  );
$$;

-- Enable RLS on ALL tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vocabulary_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uploaded_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_job_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vocabulary_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.word_meanings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.word_examples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.word_audio ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_words ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_word_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audio_recordings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pronunciation_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_tutor_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_tutor_messages ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- 1. profiles
-- ------------------------------------------------------------------------------
CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin());

CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT WITH CHECK (id = auth.uid());

CREATE POLICY profiles_update_own_or_admin ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- ------------------------------------------------------------------------------
-- 2. user_settings
-- ------------------------------------------------------------------------------
CREATE POLICY user_settings_all_own ON public.user_settings
  FOR ALL USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ------------------------------------------------------------------------------
-- 3. vocabulary_collections
-- ------------------------------------------------------------------------------
CREATE POLICY collections_select ON public.vocabulary_collections
  FOR SELECT USING (
    user_id = auth.uid() OR is_system = true OR is_public = true OR public.is_admin()
  );

CREATE POLICY collections_insert ON public.vocabulary_collections
  FOR INSERT WITH CHECK (
    (user_id = auth.uid() AND is_system = false) OR public.is_admin()
  );

CREATE POLICY collections_update ON public.vocabulary_collections
  FOR UPDATE USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK ((user_id = auth.uid() AND is_system = false) OR public.is_admin());

CREATE POLICY collections_delete ON public.vocabulary_collections
  FOR DELETE USING (user_id = auth.uid() OR public.is_admin());

-- ------------------------------------------------------------------------------
-- 4. uploaded_documents
-- ------------------------------------------------------------------------------
CREATE POLICY uploaded_documents_own ON public.uploaded_documents
  FOR ALL USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ------------------------------------------------------------------------------
-- 5. import_jobs & import_job_items
-- ------------------------------------------------------------------------------
CREATE POLICY import_jobs_select ON public.import_jobs
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY import_jobs_insert ON public.import_jobs
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY import_jobs_update ON public.import_jobs
  FOR UPDATE USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY import_jobs_delete ON public.import_jobs
  FOR DELETE USING (user_id = auth.uid());

CREATE POLICY import_job_items_own ON public.import_job_items
  FOR ALL USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid());

-- ------------------------------------------------------------------------------
-- 6. vocabulary_entries
-- ------------------------------------------------------------------------------
CREATE POLICY vocab_select ON public.vocabulary_entries
  FOR SELECT USING (owner_id = auth.uid() OR is_system = true OR public.is_admin());

CREATE POLICY vocab_insert ON public.vocabulary_entries
  FOR INSERT WITH CHECK (
    (owner_id = auth.uid() AND is_system = false) OR public.is_admin()
  );

CREATE POLICY vocab_update ON public.vocabulary_entries
  FOR UPDATE USING (owner_id = auth.uid() OR public.is_admin())
  WITH CHECK ((owner_id = auth.uid() AND is_system = false) OR public.is_admin());

CREATE POLICY vocab_delete ON public.vocabulary_entries
  FOR DELETE USING (owner_id = auth.uid() OR public.is_admin());

-- ------------------------------------------------------------------------------
-- 7. word_meanings & 8. word_examples & 9. word_audio
-- ------------------------------------------------------------------------------
CREATE POLICY word_meanings_select ON public.word_meanings
  FOR SELECT USING (
    owner_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.vocabulary_entries ve
      WHERE ve.id = vocabulary_id AND (ve.owner_id = auth.uid() OR ve.is_system = true)
    )
    OR public.is_admin()
  );

CREATE POLICY word_meanings_write ON public.word_meanings
  FOR ALL USING (owner_id = auth.uid() OR public.is_admin())
  WITH CHECK (owner_id = auth.uid() OR public.is_admin());

CREATE POLICY word_examples_select ON public.word_examples
  FOR SELECT USING (
    owner_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.vocabulary_entries ve
      WHERE ve.id = vocabulary_id AND (ve.owner_id = auth.uid() OR ve.is_system = true)
    )
    OR public.is_admin()
  );

CREATE POLICY word_examples_write ON public.word_examples
  FOR ALL USING (owner_id = auth.uid() OR public.is_admin())
  WITH CHECK (owner_id = auth.uid() OR public.is_admin());

CREATE POLICY word_audio_select ON public.word_audio
  FOR SELECT USING (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin());

CREATE POLICY word_audio_insert_own ON public.word_audio
  FOR INSERT WITH CHECK (owner_id = auth.uid() OR public.is_admin());

CREATE POLICY word_audio_delete_own ON public.word_audio
  FOR DELETE USING (owner_id = auth.uid() OR public.is_admin());

-- ------------------------------------------------------------------------------
-- 10. collection_words
-- ------------------------------------------------------------------------------
CREATE POLICY collection_words_select ON public.collection_words
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.vocabulary_collections vc
      WHERE vc.id = collection_id
        AND (vc.user_id = auth.uid() OR vc.is_system = true OR vc.is_public = true OR public.is_admin())
    )
  );

CREATE POLICY collection_words_write ON public.collection_words
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.vocabulary_collections vc
      WHERE vc.id = collection_id AND (vc.user_id = auth.uid() OR public.is_admin())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.vocabulary_collections vc
      WHERE vc.id = collection_id AND (vc.user_id = auth.uid() OR public.is_admin())
    )
  );

-- ------------------------------------------------------------------------------
-- 11..21. Strict User-Owned Personal Learning Tables
-- ------------------------------------------------------------------------------
CREATE POLICY study_plans_own ON public.study_plans
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY study_sessions_own ON public.study_sessions
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY user_word_progress_own ON public.user_word_progress
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY review_schedules_own ON public.review_schedules
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY quizzes_own ON public.quizzes
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY quiz_questions_own ON public.quiz_questions
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.quizzes q WHERE q.id = quiz_id AND q.user_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.quizzes q WHERE q.id = quiz_id AND q.user_id = auth.uid())
  );

CREATE POLICY quiz_attempts_own ON public.quiz_attempts
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY audio_recordings_own ON public.audio_recordings
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY pronunciation_attempts_own ON public.pronunciation_attempts
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY user_notes_own ON public.user_notes
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY user_favorites_own ON public.user_favorites
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY notifications_own ON public.notifications
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY ai_tutor_threads_own ON public.ai_tutor_threads
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY ai_tutor_messages_own ON public.ai_tutor_messages
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ------------------------------------------------------------------------------
-- 23. ai_usage_logs & 24. audit_logs
-- ------------------------------------------------------------------------------
CREATE POLICY ai_usage_select ON public.ai_usage_logs
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

-- Inserts into ai_usage_logs come primarily from Edge Functions (service role),
-- and learners cannot forge usage records for other users.
CREATE POLICY ai_usage_insert_own ON public.ai_usage_logs
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY audit_logs_select ON public.audit_logs
  FOR SELECT USING (actor_user_id = auth.uid() OR public.is_admin());

CREATE POLICY audit_logs_insert_own ON public.audit_logs
  FOR INSERT WITH CHECK (actor_user_id = auth.uid());

-- ------------------------------------------------------------------------------
-- Private Storage Buckets & Storage Policies
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'documents',
    'documents',
    false,
    26214400,
    ARRAY[
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv',
      'text/plain'
    ]
  ),
  (
    'user-recordings',
    'user-recordings',
    false,
    10485760,
    ARRAY['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/webm', 'audio/ogg', 'audio/mpeg']
  ),
  (
    'tts-cache',
    'tts-cache',
    false,
    5242880,
    ARRAY['audio/mpeg', 'audio/wav', 'audio/ogg']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- documents bucket: user can read/upload/update/delete ONLY inside their own folder `{auth.uid()}/...`
CREATE POLICY storage_documents_select ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY storage_documents_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY storage_documents_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);

-- user-recordings bucket: user can read/upload/delete ONLY inside `{auth.uid()}/...`
CREATE POLICY storage_recordings_select ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'user-recordings' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY storage_recordings_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'user-recordings' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY storage_recordings_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'user-recordings' AND (storage.foldername(name))[1] = auth.uid()::text);

-- tts-cache bucket: user can read their own or shared system cached audio via signed URLs
-- Service role manages shared cache generation inside Edge Function generate-speech.
CREATE POLICY storage_tts_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'tts-cache'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR (storage.foldername(name))[1] = 'system'
    )
  );
