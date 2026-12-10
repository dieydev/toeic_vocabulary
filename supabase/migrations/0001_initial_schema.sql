-- ==============================================================================
-- 0001_initial_schema.sql
-- TOEIC Vocabulary AI - Complete PostgreSQL Schema
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Custom enums for strong domain integrity
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE public.user_role AS ENUM ('learner', 'admin');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'word_status') THEN
    CREATE TYPE public.word_status AS ENUM ('new', 'learning', 'reviewing', 'mastered', 'difficult');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'import_status') THEN
    CREATE TYPE public.import_status AS ENUM (
      'uploading',
      'extracting',
      'preview_ready',
      'queued',
      'analyzing',
      'verifying',
      'completed',
      'partial_failed',
      'failed',
      'cancelled'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'import_item_status') THEN
    CREATE TYPE public.import_item_status AS ENUM ('pending', 'processing', 'completed', 'failed', 'skipped_duplicate');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'quiz_type') THEN
    CREATE TYPE public.quiz_type AS ENUM (
      'multiple_choice',
      'listening',
      'fill_blank',
      'matching',
      'sentence_completion',
      'dictation',
      'grammar_vocab',
      'synonym',
      'toeic_context',
      'mixed'
    );
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 1. profiles
-- ------------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  role public.user_role NOT NULL DEFAULT 'learner',
  current_level TEXT NOT NULL DEFAULT 'beginner', -- beginner | intermediate | upper_intermediate | advanced
  target_toeic_score INTEGER NOT NULL DEFAULT 750 CHECK (target_toeic_score BETWEEN 300 AND 990),
  exam_date DATE,
  onboarding_completed BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_active_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_profiles_role ON public.profiles(role);
CREATE INDEX idx_profiles_email ON public.profiles(email);

-- ------------------------------------------------------------------------------
-- 2. user_settings
-- ------------------------------------------------------------------------------
CREATE TABLE public.user_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  daily_new_words_goal INTEGER NOT NULL DEFAULT 20 CHECK (daily_new_words_goal BETWEEN 5 AND 150),
  daily_review_limit INTEGER NOT NULL DEFAULT 80 CHECK (daily_review_limit BETWEEN 10 AND 500),
  preferred_accent TEXT NOT NULL DEFAULT 'en-US' CHECK (preferred_accent IN ('en-US', 'en-GB')),
  tts_speed NUMERIC(3,2) NOT NULL DEFAULT 1.00 CHECK (tts_speed BETWEEN 0.60 AND 1.50),
  auto_play_audio BOOLEAN NOT NULL DEFAULT true,
  theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
  study_reminder_enabled BOOLEAN NOT NULL DEFAULT true,
  study_reminder_time TIME NOT NULL DEFAULT '20:00:00',
  fsrs_desired_retention NUMERIC(3,2) NOT NULL DEFAULT 0.90 CHECK (fsrs_desired_retention BETWEEN 0.75 AND 0.97),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 3. vocabulary_collections
-- ------------------------------------------------------------------------------
CREATE TABLE public.vocabulary_collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'TOEIC General',
  target_level TEXT NOT NULL DEFAULT '600+',
  is_system BOOLEAN NOT NULL DEFAULT false,
  is_public BOOLEAN NOT NULL DEFAULT false,
  word_count INTEGER NOT NULL DEFAULT 0 CHECK (word_count >= 0),
  source_type TEXT NOT NULL DEFAULT 'manual' CHECK (source_type IN ('manual', 'document_import', 'system_curated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_collection_owner CHECK (is_system = true OR user_id IS NOT NULL)
);

CREATE INDEX idx_collections_user ON public.vocabulary_collections(user_id);
CREATE INDEX idx_collections_system ON public.vocabulary_collections(is_system);

-- ------------------------------------------------------------------------------
-- 4. uploaded_documents
-- ------------------------------------------------------------------------------
CREATE TABLE public.uploaded_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('pdf', 'docx', 'doc', 'xlsx', 'xls', 'csv', 'txt')),
  mime_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 26214400),
  storage_path TEXT NOT NULL UNIQUE,
  is_scanned_pdf BOOLEAN NOT NULL DEFAULT false,
  ocr_used BOOLEAN NOT NULL DEFAULT false,
  extracted_text_length INTEGER NOT NULL DEFAULT 0,
  detected_word_count INTEGER NOT NULL DEFAULT 0,
  extraction_status TEXT NOT NULL DEFAULT 'uploaded' CHECK (
    extraction_status IN ('uploaded', 'extracting', 'extracted', 'failed')
  ),
  extraction_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_uploaded_documents_user ON public.uploaded_documents(user_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 5. import_jobs & import_job_items
-- ------------------------------------------------------------------------------
CREATE TABLE public.import_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  document_id UUID REFERENCES public.uploaded_documents(id) ON DELETE SET NULL,
  collection_id UUID REFERENCES public.vocabulary_collections(id) ON DELETE SET NULL,
  status public.import_status NOT NULL DEFAULT 'uploading',
  total_items INTEGER NOT NULL DEFAULT 0 CHECK (total_items >= 0),
  processed_items INTEGER NOT NULL DEFAULT 0 CHECK (processed_items >= 0),
  succeeded_items INTEGER NOT NULL DEFAULT 0 CHECK (succeeded_items >= 0),
  failed_items INTEGER NOT NULL DEFAULT 0 CHECK (failed_items >= 0),
  duplicate_items INTEGER NOT NULL DEFAULT 0 CHECK (duplicate_items >= 0),
  batch_size INTEGER NOT NULL DEFAULT 25 CHECK (batch_size BETWEEN 1 AND 100),
  current_batch INTEGER NOT NULL DEFAULT 0,
  total_batches INTEGER NOT NULL DEFAULT 0,
  checkpoint_cursor INTEGER NOT NULL DEFAULT 0,
  retry_count INTEGER NOT NULL DEFAULT 0,
  error_summary TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_import_jobs_user_status ON public.import_jobs(user_id, status, created_at DESC);

CREATE TABLE public.import_job_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.import_jobs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  row_index INTEGER NOT NULL,
  raw_word TEXT NOT NULL,
  normalized_word TEXT NOT NULL,
  raw_meaning TEXT,
  raw_pos TEXT,
  raw_example TEXT,
  batch_index INTEGER NOT NULL DEFAULT 0,
  status public.import_item_status NOT NULL DEFAULT 'pending',
  retry_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  vocabulary_entry_id UUID,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_import_job_normalized_word UNIQUE (job_id, normalized_word)
);

CREATE INDEX idx_import_items_job_status ON public.import_job_items(job_id, status, batch_index, row_index);

-- ------------------------------------------------------------------------------
-- 6. vocabulary_entries
-- ------------------------------------------------------------------------------
CREATE TABLE public.vocabulary_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  is_system BOOLEAN NOT NULL DEFAULT false,
  word TEXT NOT NULL,
  normalized_word TEXT NOT NULL,
  ipa_us TEXT NOT NULL DEFAULT '',
  ipa_uk TEXT NOT NULL DEFAULT '',
  pronunciation_variants JSONB NOT NULL DEFAULT '[]'::jsonb,
  part_of_speech TEXT NOT NULL DEFAULT 'noun',
  meaning_vi TEXT NOT NULL,
  definition_en TEXT NOT NULL DEFAULT '',
  usage_notes TEXT NOT NULL DEFAULT '',
  grammar_structures JSONB NOT NULL DEFAULT '[]'::jsonb,
  collocations JSONB NOT NULL DEFAULT '[]'::jsonb,
  synonyms JSONB NOT NULL DEFAULT '[]'::jsonb,
  antonyms JSONB NOT NULL DEFAULT '[]'::jsonb,
  word_family JSONB NOT NULL DEFAULT '[]'::jsonb,
  toeic_topic TEXT NOT NULL DEFAULT 'General Business',
  difficulty_level TEXT NOT NULL DEFAULT 'intermediate' CHECK (
    difficulty_level IN ('beginner', 'intermediate', 'upper_intermediate', 'advanced')
  ),
  toeic_score_band INTEGER NOT NULL DEFAULT 600 CHECK (toeic_score_band BETWEEN 300 AND 990),
  common_mistakes TEXT NOT NULL DEFAULT '',
  ai_analysis_json JSONB,
  ai_schema_version TEXT NOT NULL DEFAULT '1.0.0',
  ai_cached BOOLEAN NOT NULL DEFAULT false,
  analyzed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_vocab_owner CHECK (is_system = true OR owner_id IS NOT NULL)
);

CREATE UNIQUE INDEX uq_vocab_owner_word
  ON public.vocabulary_entries(owner_id, normalized_word)
  WHERE owner_id IS NOT NULL;

CREATE UNIQUE INDEX uq_vocab_system_word
  ON public.vocabulary_entries(normalized_word)
  WHERE is_system = true;

CREATE INDEX idx_vocab_topic_level ON public.vocabulary_entries(toeic_topic, difficulty_level);
CREATE INDEX idx_vocab_normalized_word ON public.vocabulary_entries(normalized_word);

ALTER TABLE public.import_job_items
  ADD CONSTRAINT fk_import_item_vocab
  FOREIGN KEY (vocabulary_entry_id) REFERENCES public.vocabulary_entries(id) ON DELETE SET NULL;

-- ------------------------------------------------------------------------------
-- 7. word_meanings
-- ------------------------------------------------------------------------------
CREATE TABLE public.word_meanings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vocabulary_id UUID NOT NULL REFERENCES public.vocabulary_entries(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  part_of_speech TEXT NOT NULL,
  ipa TEXT NOT NULL DEFAULT '',
  meaning_vi TEXT NOT NULL,
  definition_en TEXT NOT NULL DEFAULT '',
  usage_context TEXT NOT NULL DEFAULT '',
  grammar_pattern TEXT NOT NULL DEFAULT '',
  is_primary BOOLEAN NOT NULL DEFAULT false,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_word_meanings_vocab ON public.word_meanings(vocabulary_id, display_order);

-- ------------------------------------------------------------------------------
-- 8. word_examples
-- ------------------------------------------------------------------------------
CREATE TABLE public.word_examples (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vocabulary_id UUID NOT NULL REFERENCES public.vocabulary_entries(id) ON DELETE CASCADE,
  meaning_id UUID REFERENCES public.word_meanings(id) ON DELETE SET NULL,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  example_en TEXT NOT NULL,
  translation_vi TEXT NOT NULL,
  toeic_part TEXT NOT NULL DEFAULT 'Part 5',
  context_tag TEXT NOT NULL DEFAULT 'Business',
  is_ai_generated BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_word_examples_vocab ON public.word_examples(vocabulary_id);

-- ------------------------------------------------------------------------------
-- 9. word_audio
-- ------------------------------------------------------------------------------
CREATE TABLE public.word_audio (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vocabulary_id UUID REFERENCES public.vocabulary_entries(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  text_content TEXT NOT NULL,
  text_hash TEXT NOT NULL,
  accent TEXT NOT NULL CHECK (accent IN ('en-US', 'en-GB')),
  voice_name TEXT NOT NULL,
  part_of_speech TEXT NOT NULL DEFAULT '',
  speech_rate NUMERIC(3,2) NOT NULL DEFAULT 1.00,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'audio/mpeg',
  duration_ms INTEGER,
  provider TEXT NOT NULL DEFAULT 'azure_tts',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_word_audio_cache UNIQUE (text_hash, accent, voice_name, speech_rate, part_of_speech)
);

CREATE INDEX idx_word_audio_vocab ON public.word_audio(vocabulary_id);

-- ------------------------------------------------------------------------------
-- 10. collection_words
-- ------------------------------------------------------------------------------
CREATE TABLE public.collection_words (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id UUID NOT NULL REFERENCES public.vocabulary_collections(id) ON DELETE CASCADE,
  vocabulary_id UUID NOT NULL REFERENCES public.vocabulary_entries(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  scheduled_day_number INTEGER NOT NULL DEFAULT 1 CHECK (scheduled_day_number >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_collection_word UNIQUE (collection_id, vocabulary_id)
);

CREATE INDEX idx_collection_words_order ON public.collection_words(collection_id, scheduled_day_number, position);

-- ------------------------------------------------------------------------------
-- 11. study_plans
-- ------------------------------------------------------------------------------
CREATE TABLE public.study_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  collection_id UUID REFERENCES public.vocabulary_collections(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  daily_new_words INTEGER NOT NULL DEFAULT 20 CHECK (daily_new_words BETWEEN 1 AND 150),
  total_words INTEGER NOT NULL DEFAULT 0 CHECK (total_words >= 0),
  target_toeic_score INTEGER NOT NULL DEFAULT 750 CHECK (target_toeic_score BETWEEN 300 AND 990),
  current_level TEXT NOT NULL DEFAULT 'intermediate',
  exam_date DATE,
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  estimated_completion_date DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_study_plans_user ON public.study_plans(user_id, is_active);

-- ------------------------------------------------------------------------------
-- 12. study_sessions
-- ------------------------------------------------------------------------------
CREATE TABLE public.study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  study_date DATE NOT NULL DEFAULT CURRENT_DATE,
  words_learned INTEGER NOT NULL DEFAULT 0 CHECK (words_learned >= 0),
  words_reviewed INTEGER NOT NULL DEFAULT 0 CHECK (words_reviewed >= 0),
  quizzes_completed INTEGER NOT NULL DEFAULT 0 CHECK (quizzes_completed >= 0),
  pronunciations_practiced INTEGER NOT NULL DEFAULT 0 CHECK (pronunciations_practiced >= 0),
  study_minutes INTEGER NOT NULL DEFAULT 0 CHECK (study_minutes >= 0),
  goal_completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_study_session_user_date UNIQUE (user_id, study_date)
);

CREATE INDEX idx_study_sessions_user_date ON public.study_sessions(user_id, study_date DESC);

-- ------------------------------------------------------------------------------
-- 13. user_word_progress
-- ------------------------------------------------------------------------------
CREATE TABLE public.user_word_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vocabulary_id UUID NOT NULL REFERENCES public.vocabulary_entries(id) ON DELETE CASCADE,
  status public.word_status NOT NULL DEFAULT 'new',
  study_count INTEGER NOT NULL DEFAULT 0 CHECK (study_count >= 0),
  correct_count INTEGER NOT NULL DEFAULT 0 CHECK (correct_count >= 0),
  incorrect_count INTEGER NOT NULL DEFAULT 0 CHECK (incorrect_count >= 0),
  mastery_score NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (mastery_score BETWEEN 0 AND 100),
  last_pronunciation_score NUMERIC(5,2),
  is_marked_unknown BOOLEAN NOT NULL DEFAULT false,
  first_learned_at TIMESTAMPTZ,
  last_studied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_user_word_progress UNIQUE (user_id, vocabulary_id)
);

CREATE INDEX idx_user_word_progress_status ON public.user_word_progress(user_id, status);

-- ------------------------------------------------------------------------------
-- 14. review_schedules (FSRS Spaced Repetition)
-- ------------------------------------------------------------------------------
CREATE TABLE public.review_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vocabulary_id UUID NOT NULL REFERENCES public.vocabulary_entries(id) ON DELETE CASCADE,
  fsrs_state INTEGER NOT NULL DEFAULT 0 CHECK (fsrs_state BETWEEN 0 AND 3), -- 0:New,1:Learning,2:Review,3:Relearning
  stability DOUBLE PRECISION NOT NULL DEFAULT 0,
  difficulty DOUBLE PRECISION NOT NULL DEFAULT 5.0,
  elapsed_days INTEGER NOT NULL DEFAULT 0,
  scheduled_days INTEGER NOT NULL DEFAULT 0,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  last_rating INTEGER CHECK (last_rating BETWEEN 1 AND 4), -- 1:Again,2:Hard,3:Good,4:Easy
  last_review_at TIMESTAMPTZ,
  next_review_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  review_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_review_schedule_user_word UNIQUE (user_id, vocabulary_id)
);

CREATE INDEX idx_review_schedules_due ON public.review_schedules(user_id, next_review_at);

-- ------------------------------------------------------------------------------
-- 15. quizzes, 16. quiz_questions, 17. quiz_attempts
-- ------------------------------------------------------------------------------
CREATE TABLE public.quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  collection_id UUID REFERENCES public.vocabulary_collections(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  quiz_type public.quiz_type NOT NULL,
  question_count INTEGER NOT NULL CHECK (question_count > 0),
  time_limit_seconds INTEGER,
  period_scope TEXT NOT NULL DEFAULT 'custom' CHECK (period_scope IN ('custom', 'daily', 'weekly')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_quizzes_user ON public.quizzes(user_id, created_at DESC);

CREATE TABLE public.quiz_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  vocabulary_id UUID REFERENCES public.vocabulary_entries(id) ON DELETE SET NULL,
  question_order INTEGER NOT NULL,
  question_type public.quiz_type NOT NULL,
  prompt TEXT NOT NULL,
  audio_text TEXT,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  correct_answer TEXT NOT NULL,
  accepted_answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  explanation TEXT NOT NULL DEFAULT '',
  grading_rule TEXT NOT NULL DEFAULT 'exact_case_insensitive',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_quiz_questions_quiz ON public.quiz_questions(quiz_id, question_order);

CREATE TABLE public.quiz_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  score NUMERIC(5,2) NOT NULL CHECK (score BETWEEN 0 AND 100),
  correct_count INTEGER NOT NULL CHECK (correct_count >= 0),
  total_questions INTEGER NOT NULL CHECK (total_questions > 0),
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  wrong_vocabulary_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_quiz_attempts_user ON public.quiz_attempts(user_id, completed_at DESC);

-- ------------------------------------------------------------------------------
-- 18. audio_recordings & 19. pronunciation_attempts
-- ------------------------------------------------------------------------------
CREATE TABLE public.audio_recordings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vocabulary_id UUID REFERENCES public.vocabulary_entries(id) ON DELETE SET NULL,
  storage_path TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL DEFAULT 'audio/wav',
  sample_rate INTEGER NOT NULL DEFAULT 16000,
  duration_ms INTEGER NOT NULL CHECK (duration_ms > 0),
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audio_recordings_user ON public.audio_recordings(user_id, created_at DESC);

CREATE TABLE public.pronunciation_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vocabulary_id UUID REFERENCES public.vocabulary_entries(id) ON DELETE SET NULL,
  recording_id UUID REFERENCES public.audio_recordings(id) ON DELETE SET NULL,
  reference_text TEXT NOT NULL,
  recognized_text TEXT,
  accent TEXT NOT NULL DEFAULT 'en-US' CHECK (accent IN ('en-US', 'en-GB')),
  overall_score NUMERIC(5,2) CHECK (overall_score BETWEEN 0 AND 100),
  accuracy_score NUMERIC(5,2) CHECK (accuracy_score BETWEEN 0 AND 100),
  fluency_score NUMERIC(5,2) CHECK (fluency_score BETWEEN 0 AND 100),
  completeness_score NUMERIC(5,2) CHECK (completeness_score BETWEEN 0 AND 100),
  prosody_score NUMERIC(5,2) CHECK (prosody_score BETWEEN 0 AND 100),
  word_assessment JSONB,
  phoneme_assessment JSONB,
  ai_feedback_vi TEXT,
  provider_status TEXT NOT NULL DEFAULT 'success' CHECK (provider_status IN ('success', 'provider_error', 'unconfigured')),
  raw_provider_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_pronunciation_user_vocab ON public.pronunciation_attempts(user_id, vocabulary_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 20. user_notes
-- ------------------------------------------------------------------------------
CREATE TABLE public.user_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vocabulary_id UUID NOT NULL REFERENCES public.vocabulary_entries(id) ON DELETE CASCADE,
  note_content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_user_note_vocab UNIQUE (user_id, vocabulary_id)
);

-- ------------------------------------------------------------------------------
-- 21. user_favorites
-- ------------------------------------------------------------------------------
CREATE TABLE public.user_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vocabulary_id UUID NOT NULL REFERENCES public.vocabulary_entries(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_user_favorite UNIQUE (user_id, vocabulary_id)
);

CREATE INDEX idx_user_favorites_user ON public.user_favorites(user_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 22. notifications
-- ------------------------------------------------------------------------------
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'system' CHECK (category IN ('system', 'import', 'review', 'streak', 'pronunciation')),
  action_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user ON public.notifications(user_id, is_read, created_at DESC);

-- ------------------------------------------------------------------------------
-- 23. ai_usage_logs
-- ------------------------------------------------------------------------------
CREATE TABLE public.ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  feature TEXT NOT NULL,
  provider TEXT NOT NULL, -- openai | azure_tts | azure_pronunciation
  model_or_voice TEXT NOT NULL DEFAULT '',
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  audio_seconds NUMERIC(8,2) NOT NULL DEFAULT 0,
  characters_count INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd NUMERIC(10,6) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'error', 'rate_limited', 'unconfigured')),
  latency_ms INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_usage_created ON public.ai_usage_logs(created_at DESC);
CREATE INDEX idx_ai_usage_user_feature ON public.ai_usage_logs(user_id, feature, created_at DESC);

-- ------------------------------------------------------------------------------
-- 24. audit_logs
-- ------------------------------------------------------------------------------
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_actor ON public.audit_logs(actor_user_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 25 & 26. ai_tutor_threads & ai_tutor_messages
-- ------------------------------------------------------------------------------
CREATE TABLE public.ai_tutor_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Hỏi đáp TOEIC AI Tutor',
  vocabulary_id UUID REFERENCES public.vocabulary_entries(id) ON DELETE SET NULL,
  mode TEXT NOT NULL DEFAULT 'general' CHECK (
    mode IN ('meaning', 'grammar', 'compare', 'examples', 'mistake_explain', 'dialogue', 'general')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_tutor_threads_user ON public.ai_tutor_threads(user_id, updated_at DESC);

CREATE TABLE public.ai_tutor_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id UUID NOT NULL REFERENCES public.ai_tutor_threads(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_tutor_messages_thread ON public.ai_tutor_messages(thread_id, created_at ASC);
