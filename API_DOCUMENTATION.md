# Tài liệu API & Supabase Edge Functions — TOEIC Vocabulary AI

Tất cả endpoint backend chạy trên **Supabase Edge Functions (Deno/TypeScript)** và xác thực người dùng qua header `Authorization: Bearer <Supabase_JWT>`.

---

## 1. `POST /functions/v1/analyze-vocabulary`

Phân tích danh sách từ vựng (tối đa 25 từ/lần gọi), xác thực đầu ra AI bằng `AiVocabularyAnalysisSchema`, lưu cache vào `vocabulary_entries`, `word_meanings`, `word_examples`. Không tự bịa từ ngoài danh sách đầu vào.

- **Request**:
  ```json
  {
    "words": [
      { "word": "negotiate", "raw_meaning": "đàm phán", "raw_pos": "verb" }
    ],
    "force_reanalyze": false
  }
  ```
- **Response (`200`)**: `{ "ok": true, "results": [...], "from_cache_only": false }`
- **Lỗi**: `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `502 AI_SCHEMA_INVALID`, `503 PROVIDER_UNCONFIGURED`.

---

## 2. `POST /functions/v1/process-import`

Xử lý một batch nhỏ của `import_jobs` (1.250 từ được chia thành nhiều batch 15 từ) kèm checkpoint trong `import_job_items`.

- **Request**:
  ```json
  {
    "job_id": "<uuid>",
    "batch_size": 15,
    "retry_failed_only": false
  }
  ```
- **Response (`200`)**:
  ```json
  {
    "ok": true,
    "done": false,
    "job_status": "analyzing",
    "batch_succeeded": 15,
    "batch_failed": 0,
    "totals": { "completed": 30, "failed": 0, "duplicates": 2, "pending": 1218 }
  }
  ```

---

## 3. `POST /functions/v1/review-import-job`

Kiểm tra chi tiết trạng thái job, danh sách từ bị lỗi hoặc reset mục lỗi về `pending` để thử lại mà không tạo trùng lặp.

- **Request**: `{ "job_id": "<uuid>", "action": "inspect" | "reset_failed_to_pending" | "cancel" }`
- **Response (`200`)**: `{ "ok": true, "job": {...}, "summary": {...}, "failed_items": [...] }`

---

## 4. `POST /functions/v1/generate-examples`

Tạo thêm câu ví dụ chuẩn TOEIC Part 1–7 cho một `vocabulary_id`.

- **Request**: `{ "vocabulary_id": "<uuid>", "count": 2, "toeic_part": "Part 5" }`
- **Response (`200`)**: `{ "ok": true, "examples": [...] }`

---

## 5. `POST /functions/v1/generate-speech`

Tổng hợp giọng đọc chuẩn Azure Text-to-Speech (`en-US-AriaNeural` hoặc `en-GB-SoniaNeural`), hỗ trợ tốc độ `0.6–1.5`, cache file MP3 vào bucket private `tts-cache` và trả về Signed URL.

- **Request**:
  ```json
  {
    "vocabulary_id": "<uuid>",
    "text": "reimburse",
    "accent": "en-US",
    "speech_rate": 1.0,
    "part_of_speech": "verb"
  }
  ```
- **Response (`200`)**: `{ "ok": true, "cached": true, "audio_url": "https://...", "voice_name": "en-US-AriaNeural" }`
- **Lỗi**: `503 AZURE_TTS_UNCONFIGURED`, `502 AZURE_TTS_FAILED`.

---

## 6. `POST /functions/v1/assess-pronunciation`

Nhận file thu âm chuẩn **WAV PCM 16kHz 16-bit mono**, lưu file vào bucket private `user-recordings`, gửi lên **Azure Speech Pronunciation Assessment REST API**, trả về điểm thực tế (`overall_score`, `accuracy_score`, `fluency_score`, `completeness_score`, `prosody_score` nếu Azure trả về, chi tiết từng từ & từng âm vị) kèm hướng dẫn sửa lỗi tiếng Việt từ OpenAI.

- **Request**: `multipart/form-data` (`audio`: WAV file, `reference_text`, `accent`, `duration_ms`, `vocabulary_id`)
- **Response (`200`)**: `{ "ok": true, "attempt": {...}, "recording_url": "https://..." }`
- **Lỗi**: `400 UNSUPPORTED_AUDIO_FORMAT`, `422 SPEECH_NOT_RECOGNIZED`, `502 AZURE_PRONUNCIATION_ERROR`, `503 AZURE_PRONUNCIATION_UNCONFIGURED`. Không bao giờ giả lập điểm khi lỗi.

---

## 7. `POST /functions/v1/ai-tutor`

Gia sư AI TOEIC bảo mật API key, lưu lịch sử vào `ai_tutor_threads` / `ai_tutor_messages`, áp dụng giới hạn lượt/ngày (`AI_DAILY_TUTOR_LIMIT`).

- **Request**: `{ "thread_id": "<uuid>", "mode": "compare", "message": "...", "context_word": "negotiate" }`
- **Response (`200`)**: `{ "ok": true, "thread_id": "<uuid>", "message": {...}, "quota": { "used": 1, "limit": 50, "remaining": 49 } }`

---

## 8. `POST /functions/v1/generate-quiz`

Tạo đề thi cho 9 dạng Quiz TOEIC + chế độ hỗn hợp từ kho từ thật của học viên.

- **Request**: `{ "collection_id": "<uuid>", "quiz_type": "toeic_context", "question_count": 10, "period_scope": "custom", "use_ai": true }`
- **Response (`200`)**: `{ "ok": true, "quiz": {...}, "questions": [...] }`

---

## 9. PostgreSQL RPCs

- `create_import_batch_transaction(...)`
- `record_word_review(...)`
- `complete_quiz_attempt(...)`
- `get_user_dashboard_metrics(p_days)`
