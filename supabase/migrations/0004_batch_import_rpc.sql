-- ==============================================================================
-- 0004_batch_import_rpc.sql
-- Atomic Import Pipeline Transactions, Quiz Completion, and Data Deletion RPCs
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Atomic transaction to initialize a 1,250-word (or any size) import job
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_import_batch_transaction(
  p_file_name TEXT,
  p_file_type TEXT,
  p_mime_type TEXT,
  p_file_size_bytes BIGINT,
  p_storage_path TEXT,
  p_is_scanned_pdf BOOLEAN,
  p_ocr_used BOOLEAN,
  p_extracted_text_length INTEGER,
  p_collection_title TEXT,
  p_collection_category TEXT,
  p_target_level TEXT,
  p_daily_new_words INTEGER,
  p_batch_size INTEGER,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_doc_id UUID;
  v_collection_id UUID;
  v_job_id UUID;
  v_item JSONB;
  v_raw_word TEXT;
  v_norm_word TEXT;
  v_row_idx INTEGER := 0;
  v_total_input INTEGER := 0;
  v_inserted_count INTEGER := 0;
  v_duplicate_count INTEGER := 0;
  v_batch_size INTEGER := GREATEST(1, LEAST(100, COALESCE(p_batch_size, 25)));
  v_total_batches INTEGER := 0;
  v_existing_vocab_id UUID;
  v_seen_words TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Danh sách từ vựng import không được rỗng.';
  END IF;

  v_total_input := jsonb_array_length(p_items);

  INSERT INTO public.uploaded_documents (
    user_id,
    file_name,
    file_type,
    mime_type,
    file_size_bytes,
    storage_path,
    is_scanned_pdf,
    ocr_used,
    extracted_text_length,
    detected_word_count,
    extraction_status
  )
  VALUES (
    v_user_id,
    p_file_name,
    p_file_type,
    p_mime_type,
    p_file_size_bytes,
    p_storage_path,
    COALESCE(p_is_scanned_pdf, false),
    COALESCE(p_ocr_used, false),
    COALESCE(p_extracted_text_length, 0),
    v_total_input,
    'extracted'
  )
  RETURNING id INTO v_doc_id;

  INSERT INTO public.vocabulary_collections (
    user_id,
    title,
    description,
    category,
    target_level,
    is_system,
    is_public,
    source_type
  )
  VALUES (
    v_user_id,
    COALESCE(NULLIF(TRIM(p_collection_title), ''), p_file_name),
    'Bộ từ vựng trích xuất từ tài liệu ' || p_file_name,
    COALESCE(NULLIF(TRIM(p_collection_category), ''), 'TOEIC Import'),
    COALESCE(NULLIF(TRIM(p_target_level), ''), '600+'),
    false,
    false,
    'document_import'
  )
  RETURNING id INTO v_collection_id;

  INSERT INTO public.import_jobs (
    user_id,
    document_id,
    collection_id,
    status,
    total_items,
    batch_size,
    metadata
  )
  VALUES (
    v_user_id,
    v_doc_id,
    v_collection_id,
    'queued',
    v_total_input,
    v_batch_size,
    jsonb_build_object('daily_new_words', GREATEST(5, LEAST(150, COALESCE(p_daily_new_words, 20))))
  )
  RETURNING id INTO v_job_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_row_idx := v_row_idx + 1;
    v_raw_word := TRIM(COALESCE(v_item ->> 'word', ''));
    v_norm_word := LOWER(REGEXP_REPLACE(v_raw_word, '\s+', ' ', 'g'));

    IF v_norm_word = '' THEN
      CONTINUE;
    END IF;

    -- Skip in-file duplicates
    IF v_norm_word = ANY(v_seen_words) THEN
      v_duplicate_count := v_duplicate_count + 1;
      CONTINUE;
    END IF;

    v_seen_words := array_append(v_seen_words, v_norm_word);

    -- Check if user already owns this word
    SELECT id INTO v_existing_vocab_id
    FROM public.vocabulary_entries
    WHERE owner_id = v_user_id AND normalized_word = v_norm_word
    LIMIT 1;

    IF v_existing_vocab_id IS NOT NULL THEN
      v_duplicate_count := v_duplicate_count + 1;
      INSERT INTO public.import_job_items (
        job_id,
        user_id,
        row_index,
        raw_word,
        normalized_word,
        raw_meaning,
        raw_pos,
        raw_example,
        batch_index,
        status,
        vocabulary_entry_id,
        processed_at
      )
      VALUES (
        v_job_id,
        v_user_id,
        v_row_idx,
        v_raw_word,
        v_norm_word,
        NULLIF(TRIM(COALESCE(v_item ->> 'meaning_vi', '')), ''),
        NULLIF(TRIM(COALESCE(v_item ->> 'part_of_speech', '')), ''),
        NULLIF(TRIM(COALESCE(v_item ->> 'example_en', '')), ''),
        0,
        'skipped_duplicate',
        v_existing_vocab_id,
        now()
      );

      INSERT INTO public.collection_words (collection_id, vocabulary_id, position, scheduled_day_number)
      VALUES (
        v_collection_id,
        v_existing_vocab_id,
        v_row_idx,
        ((v_row_idx - 1) / GREATEST(5, COALESCE(p_daily_new_words, 20))) + 1
      )
      ON CONFLICT (collection_id, vocabulary_id) DO NOTHING;
    ELSE
      v_inserted_count := v_inserted_count + 1;
      INSERT INTO public.import_job_items (
        job_id,
        user_id,
        row_index,
        raw_word,
        normalized_word,
        raw_meaning,
        raw_pos,
        raw_example,
        batch_index,
        status
      )
      VALUES (
        v_job_id,
        v_user_id,
        v_row_idx,
        v_raw_word,
        v_norm_word,
        NULLIF(TRIM(COALESCE(v_item ->> 'meaning_vi', '')), ''),
        NULLIF(TRIM(COALESCE(v_item ->> 'part_of_speech', '')), ''),
        NULLIF(TRIM(COALESCE(v_item ->> 'example_en', '')), ''),
        ((v_inserted_count - 1) / v_batch_size) + 1,
        'pending'
      );
    END IF;
  END LOOP;

  v_total_batches := CASE WHEN v_inserted_count = 0 THEN 0 ELSE CEIL(v_inserted_count::NUMERIC / v_batch_size)::INTEGER END;

  UPDATE public.import_jobs
  SET
    total_items = v_inserted_count + v_duplicate_count,
    duplicate_items = v_duplicate_count,
    processed_items = v_duplicate_count,
    total_batches = v_total_batches,
    status = CASE WHEN v_inserted_count = 0 THEN 'completed'::public.import_status ELSE 'queued'::public.import_status END,
    completed_at = CASE WHEN v_inserted_count = 0 THEN now() ELSE NULL END
  WHERE id = v_job_id;

  INSERT INTO public.study_plans (
    user_id,
    collection_id,
    title,
    daily_new_words,
    total_words,
    estimated_completion_date
  )
  VALUES (
    v_user_id,
    v_collection_id,
    'Lộ trình: ' || COALESCE(NULLIF(TRIM(p_collection_title), ''), p_file_name),
    GREATEST(5, LEAST(150, COALESCE(p_daily_new_words, 20))),
    v_inserted_count + v_duplicate_count,
    CURRENT_DATE + CEIL((v_inserted_count + v_duplicate_count)::NUMERIC / GREATEST(5, COALESCE(p_daily_new_words, 20)))::INTEGER
  );

  RETURN jsonb_build_object(
    'job_id', v_job_id,
    'document_id', v_doc_id,
    'collection_id', v_collection_id,
    'pending_items', v_inserted_count,
    'duplicate_items', v_duplicate_count,
    'total_batches', v_total_batches
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. Atomic Quiz Completion + Weak-Word Smart Review Enqueue
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_quiz_attempt(
  p_quiz_id UUID,
  p_answers JSONB,
  p_duration_seconds INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_quiz_owner UUID;
  v_q RECORD;
  v_ans JSONB;
  v_user_ans TEXT;
  v_accepted JSONB;
  v_is_correct BOOLEAN;
  v_correct_count INTEGER := 0;
  v_total_questions INTEGER := 0;
  v_score NUMERIC(5,2) := 0;
  v_wrong_vocab_ids UUID[] := ARRAY[]::UUID[];
  v_evaluated JSONB := '[]'::jsonb;
  v_attempt_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT user_id INTO v_quiz_owner
  FROM public.quizzes
  WHERE id = p_quiz_id;

  IF v_quiz_owner IS NULL OR v_quiz_owner <> v_user_id THEN
    RAISE EXCEPTION 'Quiz không tồn tại hoặc bạn không có quyền truy cập.';
  END IF;

  FOR v_q IN
    SELECT * FROM public.quiz_questions
    WHERE quiz_id = p_quiz_id
    ORDER BY question_order ASC
  LOOP
    v_total_questions := v_total_questions + 1;
    SELECT elem INTO v_ans
    FROM jsonb_array_elements(COALESCE(p_answers, '[]'::jsonb)) elem
    WHERE (elem ->> 'question_id')::UUID = v_q.id
    LIMIT 1;

    v_user_ans := TRIM(COALESCE(v_ans ->> 'answer', ''));
    v_accepted := COALESCE(v_q.accepted_answers, '[]'::jsonb);

    v_is_correct := (
      LOWER(v_user_ans) = LOWER(TRIM(v_q.correct_answer))
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(v_accepted) a
        WHERE LOWER(TRIM(a)) = LOWER(v_user_ans)
      )
    );

    IF v_is_correct THEN
      v_correct_count := v_correct_count + 1;
    ELSIF v_q.vocabulary_id IS NOT NULL THEN
      v_wrong_vocab_ids := array_append(v_wrong_vocab_ids, v_q.vocabulary_id);
      -- Enqueue weak word for immediate Smart Review
      INSERT INTO public.review_schedules (
        user_id, vocabulary_id, fsrs_state, stability, difficulty, scheduled_days, lapses, last_rating, next_review_at
      )
      VALUES (
        v_user_id, v_q.vocabulary_id, 3, 0.5, 6.8, 0, 1, 1, now()
      )
      ON CONFLICT (user_id, vocabulary_id) DO UPDATE SET
        fsrs_state = 3,
        lapses = public.review_schedules.lapses + 1,
        last_rating = 1,
        next_review_at = LEAST(public.review_schedules.next_review_at, now());

      INSERT INTO public.user_word_progress (
        user_id, vocabulary_id, status, study_count, incorrect_count, is_marked_unknown, last_studied_at
      )
      VALUES (
        v_user_id, v_q.vocabulary_id, 'difficult', 1, 1, true, now()
      )
      ON CONFLICT (user_id, vocabulary_id) DO UPDATE SET
        status = 'difficult',
        study_count = public.user_word_progress.study_count + 1,
        incorrect_count = public.user_word_progress.incorrect_count + 1,
        is_marked_unknown = true,
        last_studied_at = now();
    END IF;

    v_evaluated := v_evaluated || jsonb_build_array(
      jsonb_build_object(
        'question_id', v_q.id,
        'vocabulary_id', v_q.vocabulary_id,
        'user_answer', v_user_ans,
        'correct_answer', v_q.correct_answer,
        'is_correct', v_is_correct,
        'explanation', v_q.explanation
      )
    );
  END LOOP;

  IF v_total_questions = 0 THEN
    RAISE EXCEPTION 'Quiz chưa có câu hỏi.';
  END IF;

  v_score := ROUND((v_correct_count::NUMERIC / v_total_questions) * 100, 2);

  INSERT INTO public.quiz_attempts (
    quiz_id,
    user_id,
    score,
    correct_count,
    total_questions,
    duration_seconds,
    answers,
    wrong_vocabulary_ids
  )
  VALUES (
    p_quiz_id,
    v_user_id,
    v_score,
    v_correct_count,
    v_total_questions,
    GREATEST(0, COALESCE(p_duration_seconds, 0)),
    v_evaluated,
    to_jsonb(v_wrong_vocab_ids)
  )
  RETURNING id INTO v_attempt_id;

  INSERT INTO public.study_sessions (user_id, study_date, quizzes_completed, study_minutes)
  VALUES (v_user_id, CURRENT_DATE, 1, GREATEST(1, COALESCE(p_duration_seconds, 60) / 60))
  ON CONFLICT (user_id, study_date) DO UPDATE SET
    quizzes_completed = public.study_sessions.quizzes_completed + 1,
    study_minutes = public.study_sessions.study_minutes + GREATEST(1, COALESCE(p_duration_seconds, 60) / 60);

  RETURN jsonb_build_object(
    'attempt_id', v_attempt_id,
    'score', v_score,
    'correct_count', v_correct_count,
    'total_questions', v_total_questions,
    'wrong_vocabulary_ids', to_jsonb(v_wrong_vocab_ids),
    'results', v_evaluated
  );
END;
$$;
