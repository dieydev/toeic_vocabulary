# Thiết kế cơ sở dữ liệu — TOEIC Vocabulary AI

Tất cả migrations nằm trong `supabase/migrations/` (`0001_initial_schema.sql` đến `0004_batch_import_rpc.sql`).

## 1. Danh sách bảng (27 bảng)

| Nhóm | Bảng | Vai trò chính |
| --- | --- | --- |
| Tài khoản & Cấu hình | `profiles`, `user_settings`, `notifications` | Hồ sơ học viên, mục tiêu TOEIC, vai trò (`learner`/`admin`), thiết lập FSRS & TTS |
| Import 1.250 từ | `uploaded_documents`, `import_jobs`, `import_job_items` | Theo dõi file tải lên, trạng thái OCR, batch checkpoint và retry lỗi từng dòng |
| Kho từ vựng | `vocabulary_collections`, `vocabulary_entries`, `word_meanings`, `word_examples`, `word_audio`, `collection_words` | Kho từ cá nhân/hệ thống, đa nghĩa, đa phát âm, ví dụ TOEIC, cache TTS |
| Học tập & Ôn tập | `study_plans`, `study_sessions`, `user_word_progress`, `review_schedules`, `user_notes`, `user_favorites` | Lộ trình ngày, chuỗi streak, trạng thái FSRS, ghi chú & từ yêu thích |
| Kiểm tra & Phát âm | `quizzes`, `quiz_questions`, `quiz_attempts`, `audio_recordings`, `pronunciation_attempts` | Đề quiz 9 dạng, điểm thi, từ sai, file WAV & chi tiết điểm âm vị Azure |
| Gia sư & Quản trị | `ai_tutor_threads`, `ai_tutor_messages`, `ai_usage_logs`, `audit_logs` | Lịch sử chat AI Tutor, thống kê token/chi phí USD và audit log |

## 2. Ràng buộc toàn vẹn & Chỉ mục chính

- **Khóa chính UUID** trên toàn bộ bảng nghiệp vụ (`DEFAULT gen_random_uuid()`).
- **Chống trùng từ vựng**:
  - `uq_vocab_owner_word`: `UNIQUE (owner_id, normalized_word) WHERE owner_id IS NOT NULL`
  - `uq_vocab_system_word`: `UNIQUE (normalized_word) WHERE is_system = true`
  - `uq_import_job_normalized_word`: `UNIQUE (job_id, normalized_word)`
  - `uq_collection_word`: `UNIQUE (collection_id, vocabulary_id)`
- **Cache TTS**: `uq_word_audio_cache` trên `(text_hash, accent, voice_name, speech_rate, part_of_speech)`.
- **Chỉ mục hiệu năng**: `idx_review_schedules_due(user_id, next_review_at)`, `idx_study_sessions_user_date(user_id, study_date DESC)`, `idx_import_items_job_status(job_id, status, batch_index, row_index)`.

## 3. Row Level Security (RLS) & Storage Policies

- Mọi bảng đều bật `ENABLE ROW LEVEL SECURITY`.
- Dữ liệu cá nhân chỉ cho phép chủ sở hữu (`user_id = auth.uid()` hoặc `owner_id = auth.uid()`) đọc/ghi/xóa.
- `vocabulary_entries` & `vocabulary_collections` chỉ cho phép người dùng khác đọc nếu `is_system = true` (hoặc `is_public = true` với collection).
- Trigger `trg_profiles_role_guard` chặn mọi nỗ lực tự thay đổi cột `role` hoặc `is_active` nếu không phải `service_role` hoặc admin hiện hữu (`public.is_admin()`).
- 3 bucket Storage (`documents`, `user-recordings`, `tts-cache`) đều `public = false` và kiểm tra `(storage.foldername(name))[1] = auth.uid()::text`.

## 4. Database Functions & Triggers

- `handle_new_user()`: Tự động tạo `profiles`, `user_settings` và thông báo chào mừng khi user đăng ký qua `auth.users`.
- `sync_collection_word_count()`: Tự động cập nhật `word_count` khi thêm/xóa `collection_words`.
- `create_import_batch_transaction(...)`: Tạo đồng thời document, collection, import job, import job items (lọc trùng) và study plan trong một transaction.
- `record_word_review(...)`: Cập nhật nguyên tử `user_word_progress`, `review_schedules` (FSRS) và `study_sessions`.
- `complete_quiz_attempt(...)`: Chấm điểm quiz server-side, lưu `quiz_attempts`, cộng `study_sessions` và đẩy từ sai vào `review_schedules`.
- `get_user_dashboard_metrics(p_days)`: Tính toán tổng số từ, streak liên tiếp, điểm TB quiz/phát âm, chuỗi 7/30 ngày và phân tích chủ đề mạnh/yếu trực tiếp từ dữ liệu thật.
