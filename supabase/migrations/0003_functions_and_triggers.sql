-- ==============================================================================
-- 0003_functions_and_triggers.sql
-- Triggers, Atomic Transactions, Analytics RPCs, and Security Guards
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Automatic updated_at trigger
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'profiles',
    'user_settings',
    'vocabulary_collections',
    'uploaded_documents',
    'import_jobs',
    'import_job_items',
    'vocabulary_entries',
    'study_plans',
    'study_sessions',
    'user_word_progress',
    'review_schedules',
    'user_notes',
    'ai_tutor_threads'
  ]
  LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;
       CREATE TRIGGER trg_%I_updated_at
       BEFORE UPDATE ON public.%I
       FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl, tbl, tbl, tbl
    );
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 2. Prevent privilege escalation on profiles.role
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_privileged_profile_updates()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active)
     AND auth.role() <> 'service_role'
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Không có quyền thay đổi vai trò hoặc trạng thái tài khoản.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_role_guard ON public.profiles;
CREATE TRIGGER trg_profiles_role_guard
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_privileged_profile_updates();

-- ------------------------------------------------------------------------------
-- 3. Auto-provision profile + settings + welcome notification on user signup
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.notifications (user_id, title, body, category, action_url)
  VALUES (
    NEW.id,
    'Chào mừng đến với TOEIC Vocabulary AI',
    'Hãy tải lên bộ từ vựng TOEIC (PDF, Word, Excel, CSV, TXT) hoặc chọn mục tiêu học hằng ngày để bắt đầu.',
    'system',
    '/onboarding'
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ------------------------------------------------------------------------------
-- 4. Maintain collection word_count automatically
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_collection_word_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_col_id UUID;
BEGIN
  target_col_id := COALESCE(NEW.collection_id, OLD.collection_id);
  UPDATE public.vocabulary_collections
  SET word_count = (
    SELECT COUNT(*)::INTEGER
    FROM public.collection_words
    WHERE collection_id = target_col_id
  )
  WHERE id = target_col_id;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_collection_words_count ON public.collection_words;
CREATE TRIGGER trg_collection_words_count
  AFTER INSERT OR DELETE ON public.collection_words
  FOR EACH ROW EXECUTE FUNCTION public.sync_collection_word_count();

-- ------------------------------------------------------------------------------
-- 5. Atomic Transaction: record learning / flashcard / FSRS review progress
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_word_review(
  p_vocabulary_id UUID,
  p_rating INTEGER, -- 1:Again, 2:Hard, 3:Good, 4:Easy
  p_fsrs_state INTEGER,
  p_stability DOUBLE PRECISION,
  p_difficulty DOUBLE PRECISION,
  p_elapsed_days INTEGER,
  p_scheduled_days INTEGER,
  p_next_review_at TIMESTAMPTZ,
  p_is_new_learn BOOLEAN DEFAULT false,
  p_marked_unknown BOOLEAN DEFAULT false,
  p_study_minutes INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_is_correct BOOLEAN := (p_rating >= 3 AND NOT p_marked_unknown);
  v_new_status public.word_status;
  v_prev_reps INTEGER := 0;
  v_prev_lapses INTEGER := 0;
  v_prev_history JSONB := '[]'::jsonb;
  v_daily_goal INTEGER := 20;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_rating NOT BETWEEN 1 AND 4 THEN
    RAISE EXCEPTION 'Invalid rating (must be 1..4)';
  END IF;

  SELECT daily_new_words_goal INTO v_daily_goal
  FROM public.user_settings
  WHERE user_id = v_user_id;
  v_daily_goal := COALESCE(v_daily_goal, 20);

  IF p_marked_unknown OR p_rating = 1 THEN
    v_new_status := 'difficult';
  ELSIF p_rating = 4 AND p_scheduled_days >= 14 THEN
    v_new_status := 'mastered';
  ELSIF p_scheduled_days >= 3 THEN
    v_new_status := 'reviewing';
  ELSE
    v_new_status := 'learning';
  END IF;

  INSERT INTO public.user_word_progress (
    user_id,
    vocabulary_id,
    status,
    study_count,
    correct_count,
    incorrect_count,
    mastery_score,
    is_marked_unknown,
    first_learned_at,
    last_studied_at
  )
  VALUES (
    v_user_id,
    p_vocabulary_id,
    v_new_status,
    1,
    CASE WHEN v_is_correct THEN 1 ELSE 0 END,
    CASE WHEN v_is_correct THEN 0 ELSE 1 END,
    CASE WHEN v_is_correct THEN (p_rating * 25.0) ELSE 20.0 END,
    p_marked_unknown,
    now(),
    now()
  )
  ON CONFLICT (user_id, vocabulary_id) DO UPDATE SET
    status = CASE
      WHEN p_marked_unknown OR p_rating = 1 THEN 'difficult'::public.word_status
      WHEN public.user_word_progress.correct_count + (CASE WHEN v_is_correct THEN 1 ELSE 0 END) >= 4
           AND p_scheduled_days >= 14 THEN 'mastered'::public.word_status
      WHEN p_scheduled_days >= 3 THEN 'reviewing'::public.word_status
      ELSE 'learning'::public.word_status
    END,
    study_count = public.user_word_progress.study_count + 1,
    correct_count = public.user_word_progress.correct_count + (CASE WHEN v_is_correct THEN 1 ELSE 0 END),
    incorrect_count = public.user_word_progress.incorrect_count + (CASE WHEN v_is_correct THEN 0 ELSE 1 END),
    mastery_score = LEAST(
      100,
      GREATEST(
        0,
        ROUND(
          (
            (public.user_word_progress.correct_count + (CASE WHEN v_is_correct THEN 1 ELSE 0 END))::NUMERIC
            / GREATEST(1, public.user_word_progress.study_count + 1)
          ) * 100,
          2
        )
      )
    ),
    is_marked_unknown = p_marked_unknown,
    first_learned_at = COALESCE(public.user_word_progress.first_learned_at, now()),
    last_studied_at = now();

  SELECT reps, lapses, review_history
  INTO v_prev_reps, v_prev_lapses, v_prev_history
  FROM public.review_schedules
  WHERE user_id = v_user_id AND vocabulary_id = p_vocabulary_id;

  v_prev_reps := COALESCE(v_prev_reps, 0);
  v_prev_lapses := COALESCE(v_prev_lapses, 0);
  v_prev_history := COALESCE(v_prev_history, '[]'::jsonb);

  INSERT INTO public.review_schedules (
    user_id,
    vocabulary_id,
    fsrs_state,
    stability,
    difficulty,
    elapsed_days,
    scheduled_days,
    reps,
    lapses,
    last_rating,
    last_review_at,
    next_review_at,
    review_history
  )
  VALUES (
    v_user_id,
    p_vocabulary_id,
    p_fsrs_state,
    p_stability,
    p_difficulty,
    p_elapsed_days,
    p_scheduled_days,
    1,
    CASE WHEN p_rating = 1 THEN 1 ELSE 0 END,
    p_rating,
    now(),
    p_next_review_at,
    jsonb_build_array(
      jsonb_build_object(
        'reviewed_at', now(),
        'rating', p_rating,
        'scheduled_days', p_scheduled_days,
        'stability', ROUND(p_stability::numeric, 2)
      )
    )
  )
  ON CONFLICT (user_id, vocabulary_id) DO UPDATE SET
    fsrs_state = p_fsrs_state,
    stability = p_stability,
    difficulty = p_difficulty,
    elapsed_days = p_elapsed_days,
    scheduled_days = p_scheduled_days,
    reps = v_prev_reps + 1,
    lapses = v_prev_lapses + (CASE WHEN p_rating = 1 THEN 1 ELSE 0 END),
    last_rating = p_rating,
    last_review_at = now(),
    next_review_at = p_next_review_at,
    review_history = (
      SELECT jsonb_agg(item)
      FROM (
        SELECT item
        FROM jsonb_array_elements(
          v_prev_history || jsonb_build_array(
            jsonb_build_object(
              'reviewed_at', now(),
              'rating', p_rating,
              'scheduled_days', p_scheduled_days,
              'stability', ROUND(p_stability::numeric, 2)
            )
          )
        ) AS item
        OFFSET GREATEST(0, jsonb_array_length(v_prev_history) - 29)
      ) sub
    );

  INSERT INTO public.study_sessions (
    user_id,
    study_date,
    words_learned,
    words_reviewed,
    study_minutes,
    goal_completed
  )
  VALUES (
    v_user_id,
    CURRENT_DATE,
    CASE WHEN p_is_new_learn THEN 1 ELSE 0 END,
    CASE WHEN p_is_new_learn THEN 0 ELSE 1 END,
    GREATEST(0, p_study_minutes),
    (CASE WHEN p_is_new_learn THEN 1 ELSE 0 END) >= v_daily_goal
  )
  ON CONFLICT (user_id, study_date) DO UPDATE SET
    words_learned = public.study_sessions.words_learned + (CASE WHEN p_is_new_learn THEN 1 ELSE 0 END),
    words_reviewed = public.study_sessions.words_reviewed + (CASE WHEN p_is_new_learn THEN 0 ELSE 1 END),
    study_minutes = public.study_sessions.study_minutes + GREATEST(0, p_study_minutes),
    goal_completed = (
      public.study_sessions.words_learned + (CASE WHEN p_is_new_learn THEN 1 ELSE 0 END)
    ) >= v_daily_goal;

  RETURN jsonb_build_object(
    'vocabulary_id', p_vocabulary_id,
    'status', v_new_status,
    'next_review_at', p_next_review_at
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 6. Real User Dashboard & Analytics Metrics RPC
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_user_dashboard_metrics(p_days INTEGER DEFAULT 30)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_total_words INTEGER := 0;
  v_learned_words INTEGER := 0;
  v_mastered_words INTEGER := 0;
  v_due_reviews INTEGER := 0;
  v_study_days INTEGER := 0;
  v_streak INTEGER := 0;
  v_avg_quiz NUMERIC(5,2) := NULL;
  v_avg_pronunciation NUMERIC(5,2) := NULL;
  v_daily_goal INTEGER := 20;
  v_series JSONB := '[]'::jsonb;
  v_topics JSONB := '[]'::jsonb;
  v_check_date DATE := CURRENT_DATE;
  v_has_activity BOOLEAN;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT daily_new_words_goal INTO v_daily_goal
  FROM public.user_settings
  WHERE user_id = v_user_id;
  v_daily_goal := COALESCE(v_daily_goal, 20);

  SELECT COUNT(DISTINCT ve.id)::INTEGER INTO v_total_words
  FROM public.vocabulary_entries ve
  LEFT JOIN public.collection_words cw ON cw.vocabulary_id = ve.id
  LEFT JOIN public.vocabulary_collections vc ON vc.id = cw.collection_id
  WHERE ve.owner_id = v_user_id OR vc.user_id = v_user_id OR ve.is_system = true;

  SELECT
    COUNT(*) FILTER (WHERE status <> 'new')::INTEGER,
    COUNT(*) FILTER (WHERE status = 'mastered')::INTEGER
  INTO v_learned_words, v_mastered_words
  FROM public.user_word_progress
  WHERE user_id = v_user_id;

  SELECT COUNT(*)::INTEGER INTO v_due_reviews
  FROM public.review_schedules
  WHERE user_id = v_user_id AND next_review_at <= now();

  SELECT COUNT(*)::INTEGER INTO v_study_days
  FROM public.study_sessions
  WHERE user_id = v_user_id AND (words_learned + words_reviewed + quizzes_completed + pronunciations_practiced) > 0;

  -- Calculate active streak ending today or yesterday
  LOOP
    SELECT EXISTS (
      SELECT 1 FROM public.study_sessions
      WHERE user_id = v_user_id
        AND study_date = v_check_date
        AND (words_learned + words_reviewed + quizzes_completed + pronunciations_practiced) > 0
    ) INTO v_has_activity;

    IF v_has_activity THEN
      v_streak := v_streak + 1;
      v_check_date := v_check_date - 1;
    ELSE
      IF v_check_date = CURRENT_DATE THEN
        v_check_date := v_check_date - 1;
      ELSE
        EXIT;
      END IF;
    END IF;
    EXIT WHEN v_streak > 3650;
  END LOOP;

  SELECT ROUND(AVG(score), 1) INTO v_avg_quiz
  FROM public.quiz_attempts
  WHERE user_id = v_user_id;

  SELECT ROUND(AVG(overall_score), 1) INTO v_avg_pronunciation
  FROM public.pronunciation_attempts
  WHERE user_id = v_user_id AND overall_score IS NOT NULL;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'date', d::DATE,
        'words_learned', COALESCE(ss.words_learned, 0),
        'words_reviewed', COALESCE(ss.words_reviewed, 0),
        'quizzes_completed', COALESCE(ss.quizzes_completed, 0),
        'pronunciations_practiced', COALESCE(ss.pronunciations_practiced, 0),
        'study_minutes', COALESCE(ss.study_minutes, 0)
      ) ORDER BY d::DATE
    ),
    '[]'::jsonb
  )
  INTO v_series
  FROM generate_series(CURRENT_DATE - (GREATEST(1, p_days) - 1), CURRENT_DATE, INTERVAL '1 day') AS d
  LEFT JOIN public.study_sessions ss
    ON ss.user_id = v_user_id AND ss.study_date = d::DATE;

  SELECT COALESCE(
    jsonb_agg(t ORDER BY t.accuracy ASC),
    '[]'::jsonb
  )
  INTO v_topics
  FROM (
    SELECT
      ve.toeic_topic AS topic,
      COUNT(*)::INTEGER AS total_words,
      COUNT(*) FILTER (WHERE uwp.status = 'mastered')::INTEGER AS mastered_words,
      COALESCE(ROUND(AVG(uwp.mastery_score), 1), 0) AS accuracy
    FROM public.vocabulary_entries ve
    LEFT JOIN public.user_word_progress uwp
      ON uwp.vocabulary_id = ve.id AND uwp.user_id = v_user_id
    WHERE ve.owner_id = v_user_id OR ve.is_system = true
    GROUP BY ve.toeic_topic
    ORDER BY accuracy ASC, total_words DESC
    LIMIT 12
  ) t;

  RETURN jsonb_build_object(
    'total_words', COALESCE(v_total_words, 0),
    'learned_words', COALESCE(v_learned_words, 0),
    'mastered_words', COALESCE(v_mastered_words, 0),
    'due_reviews', COALESCE(v_due_reviews, 0),
    'study_days', COALESCE(v_study_days, 0),
    'streak', v_streak,
    'avg_quiz_score', v_avg_quiz,
    'avg_pronunciation_score', v_avg_pronunciation,
    'daily_goal', v_daily_goal,
    'estimated_days_remaining', CASE
      WHEN GREATEST(0, COALESCE(v_total_words, 0) - COALESCE(v_learned_words, 0)) = 0 THEN 0
      ELSE CEIL(GREATEST(0, COALESCE(v_total_words, 0) - COALESCE(v_learned_words, 0))::NUMERIC / GREATEST(1, v_daily_goal))
    END,
    'daily_series', v_series,
    'topic_breakdown', v_topics
  );
END;
$$;
