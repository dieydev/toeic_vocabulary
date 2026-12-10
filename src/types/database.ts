export type UserRole = 'learner' | 'admin';
export type WordStatus = 'new' | 'learning' | 'reviewing' | 'mastered' | 'difficult';
export type DifficultyLevel = 'beginner' | 'intermediate' | 'upper_intermediate' | 'advanced';
export type AccentType = 'en-US' | 'en-GB';
export type ThemePreference = 'light' | 'dark' | 'system';

export type ImportStatus =
  | 'uploading'
  | 'extracting'
  | 'preview_ready'
  | 'queued'
  | 'analyzing'
  | 'verifying'
  | 'completed'
  | 'partial_failed'
  | 'failed'
  | 'cancelled';

export type ImportItemStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'skipped_duplicate';

export type QuizType =
  | 'multiple_choice'
  | 'listening'
  | 'fill_blank'
  | 'matching'
  | 'sentence_completion'
  | 'dictation'
  | 'grammar_vocab'
  | 'synonym'
  | 'toeic_context'
  | 'mixed';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  role: UserRole;
  current_level: DifficultyLevel;
  target_toeic_score: number;
  exam_date: string | null;
  onboarding_completed: boolean;
  is_active: boolean;
  last_active_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserSettings {
  id: string;
  user_id: string;
  daily_new_words_goal: number;
  daily_review_limit: number;
  preferred_accent: AccentType;
  tts_speed: number;
  auto_play_audio: boolean;
  theme: ThemePreference;
  study_reminder_enabled: boolean;
  study_reminder_time: string;
  fsrs_desired_retention: number;
  created_at: string;
  updated_at: string;
}

export interface VocabularyCollection {
  id: string;
  user_id: string | null;
  title: string;
  description: string;
  category: string;
  target_level: string;
  is_system: boolean;
  is_public: boolean;
  word_count: number;
  source_type: 'manual' | 'document_import' | 'system_curated';
  created_at: string;
  updated_at: string;
}

export interface UploadedDocument {
  id: string;
  user_id: string;
  file_name: string;
  file_type: 'pdf' | 'docx' | 'doc' | 'xlsx' | 'xls' | 'csv' | 'txt';
  mime_type: string;
  file_size_bytes: number;
  storage_path: string;
  is_scanned_pdf: boolean;
  ocr_used: boolean;
  extracted_text_length: number;
  detected_word_count: number;
  extraction_status: 'uploaded' | 'extracting' | 'extracted' | 'failed';
  extraction_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface ImportJob {
  id: string;
  user_id: string;
  document_id: string | null;
  collection_id: string | null;
  status: ImportStatus;
  total_items: number;
  processed_items: number;
  succeeded_items: number;
  failed_items: number;
  duplicate_items: number;
  batch_size: number;
  current_batch: number;
  total_batches: number;
  checkpoint_cursor: number;
  retry_count: number;
  error_summary: string | null;
  metadata: Record<string, unknown>;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ImportJobItem {
  id: string;
  job_id: string;
  user_id: string;
  row_index: number;
  raw_word: string;
  normalized_word: string;
  raw_meaning: string | null;
  raw_pos: string | null;
  raw_example: string | null;
  batch_index: number;
  status: ImportItemStatus;
  retry_count: number;
  error_message: string | null;
  vocabulary_entry_id: string | null;
  processed_at: string | null;
}

export interface WordFamilyItem {
  word: string;
  part_of_speech: string;
  meaning_vi: string;
}

export interface PronunciationVariant {
  pos: string;
  ipa_us: string;
  ipa_uk: string;
  note: string;
}

export interface WordMeaning {
  id: string;
  vocabulary_id: string;
  part_of_speech: string;
  ipa: string;
  meaning_vi: string;
  definition_en: string;
  usage_context: string;
  grammar_pattern: string;
  is_primary: boolean;
  display_order: number;
}

export interface WordExample {
  id: string;
  vocabulary_id: string;
  meaning_id: string | null;
  example_en: string;
  translation_vi: string;
  toeic_part: string;
  context_tag: string;
  is_ai_generated: boolean;
}

export interface VocabularyEntry {
  id: string;
  owner_id: string | null;
  is_system: boolean;
  word: string;
  normalized_word: string;
  ipa_us: string;
  ipa_uk: string;
  pronunciation_variants: PronunciationVariant[];
  part_of_speech: string;
  meaning_vi: string;
  definition_en: string;
  usage_notes: string;
  grammar_structures: string[];
  collocations: string[];
  synonyms: string[];
  antonyms: string[];
  word_family: WordFamilyItem[];
  toeic_topic: string;
  difficulty_level: DifficultyLevel;
  toeic_score_band: number;
  common_mistakes: string;
  ai_cached: boolean;
  analyzed_at: string | null;
  created_at: string;
  updated_at: string;
  word_meanings?: WordMeaning[];
  word_examples?: WordExample[];
  user_word_progress?: UserWordProgress[];
  review_schedules?: ReviewSchedule[];
}

export interface StudyPlan {
  id: string;
  user_id: string;
  collection_id: string | null;
  title: string;
  daily_new_words: number;
  total_words: number;
  target_toeic_score: number;
  current_level: string;
  exam_date: string | null;
  start_date: string;
  estimated_completion_date: string | null;
  is_active: boolean;
  created_at: string;
}

export interface StudySession {
  id: string;
  user_id: string;
  study_date: string;
  words_learned: number;
  words_reviewed: number;
  quizzes_completed: number;
  pronunciations_practiced: number;
  study_minutes: number;
  goal_completed: boolean;
}

export interface UserWordProgress {
  id: string;
  user_id: string;
  vocabulary_id: string;
  status: WordStatus;
  study_count: number;
  correct_count: number;
  incorrect_count: number;
  mastery_score: number;
  last_pronunciation_score: number | null;
  is_marked_unknown: boolean;
  first_learned_at: string | null;
  last_studied_at: string | null;
}

export interface ReviewSchedule {
  id: string;
  user_id: string;
  vocabulary_id: string;
  fsrs_state: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  last_rating: number | null;
  last_review_at: string | null;
  next_review_at: string;
  review_history: Array<{
    reviewed_at: string;
    rating: number;
    scheduled_days: number;
    stability: number;
  }>;
}

export interface Quiz {
  id: string;
  user_id: string;
  collection_id: string | null;
  title: string;
  quiz_type: QuizType;
  question_count: number;
  time_limit_seconds: number | null;
  period_scope: 'custom' | 'daily' | 'weekly';
  created_at: string;
}

export interface QuizQuestion {
  id: string;
  quiz_id: string;
  vocabulary_id: string | null;
  question_order: number;
  question_type: QuizType;
  prompt: string;
  audio_text: string | null;
  options: string[];
  correct_answer: string;
  accepted_answers: string[];
  explanation: string;
  grading_rule: string;
}

export interface QuizAttempt {
  id: string;
  quiz_id: string;
  user_id: string;
  score: number;
  correct_count: number;
  total_questions: number;
  duration_seconds: number;
  answers: Array<{
    question_id: string;
    vocabulary_id: string | null;
    user_answer: string;
    correct_answer: string;
    is_correct: boolean;
    explanation: string;
  }>;
  wrong_vocabulary_ids: string[];
  completed_at: string;
}

export interface PronunciationWordAssessment {
  word: string;
  accuracy_score: number | null;
  error_type: string;
  phonemes: Array<{
    phoneme: string;
    accuracy_score: number | null;
  }>;
}

export interface PronunciationAttempt {
  id: string;
  user_id: string;
  vocabulary_id: string | null;
  recording_id: string | null;
  reference_text: string;
  recognized_text: string | null;
  accent: AccentType;
  overall_score: number | null;
  accuracy_score: number | null;
  fluency_score: number | null;
  completeness_score: number | null;
  prosody_score: number | null;
  word_assessment: PronunciationWordAssessment[] | null;
  phoneme_assessment: Array<{ word: string; phoneme: string; accuracy_score: number | null }> | null;
  ai_feedback_vi: string | null;
  provider_status: 'success' | 'provider_error' | 'unconfigured';
  created_at: string;
}

export interface AudioRecording {
  id: string;
  user_id: string;
  vocabulary_id: string | null;
  storage_path: string;
  mime_type: string;
  sample_rate: number;
  duration_ms: number;
  file_size_bytes: number;
  created_at: string;
}

export interface UserNote {
  id: string;
  user_id: string;
  vocabulary_id: string;
  note_content: string;
  updated_at: string;
}

export interface UserFavorite {
  id: string;
  user_id: string;
  vocabulary_id: string;
  created_at: string;
  vocabulary_entries?: VocabularyEntry;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  body: string;
  category: 'system' | 'import' | 'review' | 'streak' | 'pronunciation';
  action_url: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AiUsageLog {
  id: string;
  user_id: string | null;
  feature: string;
  provider: string;
  model_or_voice: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  audio_seconds: number;
  characters_count: number;
  estimated_cost_usd: number;
  status: 'success' | 'error' | 'rate_limited' | 'unconfigured';
  latency_ms: number;
  error_message: string | null;
  created_at: string;
}

export interface AiTutorThread {
  id: string;
  user_id: string;
  title: string;
  vocabulary_id: string | null;
  mode: 'meaning' | 'grammar' | 'compare' | 'examples' | 'mistake_explain' | 'dialogue' | 'general';
  created_at: string;
  updated_at: string;
}

export interface AiTutorMessage {
  id: string;
  thread_id: string;
  user_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  tokens_used: number;
  created_at: string;
}

export interface DashboardMetrics {
  total_words: number;
  learned_words: number;
  mastered_words: number;
  due_reviews: number;
  study_days: number;
  streak: number;
  avg_quiz_score: number | null;
  avg_pronunciation_score: number | null;
  daily_goal: number;
  estimated_days_remaining: number;
  daily_series: Array<{
    date: string;
    words_learned: number;
    words_reviewed: number;
    quizzes_completed: number;
    pronunciations_practiced: number;
    study_minutes: number;
  }>;
  topic_breakdown: Array<{
    topic: string;
    total_words: number;
    mastered_words: number;
    accuracy: number;
  }>;
}
