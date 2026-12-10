# Kiến trúc hệ thống — TOEIC Vocabulary AI

## 1. Luồng tổng quan

```text
React 19 Frontend (Vite + TypeScript + TanStack Query + Zustand)
  ├── Client-side Extraction: PDF.js (text layer) / Tesseract.js (OCR PDF scan) / Mammoth (.docx) / SheetJS (.xlsx, .csv)
  ├── Client-side Audio Capture: Web Audio API -> Resample 16kHz -> WAV PCM 16-bit Mono
  └── Supabase JavaScript Client
        ├── Supabase Auth (JWT Session, Email/Password, Password Reset)
        ├── PostgreSQL + Row Level Security (RLS) + Atomic RPC Transactions
        ├── Supabase Private Storage (`documents`, `user-recordings`, `tts-cache`)
        └── Supabase Edge Functions (Deno / TypeScript)
              ├── OpenAI API (Phân tích từ vựng, Ví dụ, Quiz, AI Tutor, Phản hồi phát âm)
              └── Azure AI Speech (Neural TTS & Pronunciation Assessment REST API)
```

## 2. Nguyên tắc bảo mật & Phân tách trách nhiệm

1. **Không gọi trực tiếp AI/Speech API từ React**: Toàn bộ `OPENAI_API_KEY`, `AZURE_SPEECH_KEY`, và `SUPABASE_SERVICE_ROLE_KEY` chỉ tồn tại trong Supabase Edge Function Secrets, tuyệt đối không gắn tiền tố `VITE_`.
2. **Xác thực người dùng ở mọi lớp**:
   - Mọi Edge Function riêng tư gọi `requireAuthenticatedUser(req)` để xác thực JWT từ header `Authorization: Bearer ...` thông qua `supabase.auth.getUser()`.
   - Mọi bảng dữ liệu cá nhân bật `ROW LEVEL SECURITY` và kiểm tra `auth.uid()`, không tin vào `user_id` do client gửi.
   - Trigger `prevent_privileged_profile_updates` ngăn học viên tự nâng `role` thành `admin`.
3. **Bucket riêng tư hoàn toàn**: `documents`, `user-recordings`, `tts-cache` đều đặt `public = false`, phân vùng theo `{auth.uid()}/...` và phát lại qua Signed URL ngắn hạn.
4. **Không giả lập dữ liệu sản phẩm**: Khi thiếu biến môi trường Supabase hoặc Azure/OpenAI chưa cấu hình, ứng dụng hiển thị trạng thái chính xác, không tự tạo điểm phát âm hay tiến độ ảo.

## 3. Kiến trúc Batch Pipeline cho 1.250+ từ

1. **Trích xuất & Chuẩn hóa trên trình duyệt**: Tệp được kiểm tra dung lượng (<= 25 MB), đọc nội dung văn bản hoặc chạy OCR nếu là PDF scan, tách từ/loại từ/nghĩa/ví dụ, chuẩn hóa chữ thường, đánh dấu từ trùng trong file.
2. **Xem trước & Chỉnh sửa**: Người dùng sửa trực tiếp bảng kết quả, chọn cấu hình bộ từ và số từ/ngày.
3. **Khởi tạo giao dịch nguyên tử (`create_import_batch_transaction`)**:
   - Tải tệp gốc lên bucket private `documents`.
   - Trong một transaction PostgreSQL: tạo `uploaded_documents`, `vocabulary_collections`, `import_jobs`, `study_plans`, lọc trùng với kho từ hiện có của user (`skipped_duplicate`), và chia các từ mới thành các `import_job_items` theo `batch_index` (mặc định 15 từ/batch).
4. **Thực thi từng batch (`process-import`)**:
   - Edge Function chỉ xử lý tối đa `batch_size` (<= 25) từ ở trạng thái `pending` trong một lần gọi để nằm trong giới hạn timeout/CPU/memory của Edge Runtime.
   - Kết quả từng từ được xác thực bằng Zod `AiVocabularyAnalysisSchema` (từ chối từ bịa thêm ngoài danh sách đầu vào), lưu vào `vocabulary_entries`, `word_meanings`, `word_examples`, `collection_words` và cập nhật `checkpoint_cursor`.
   - Nếu một batch gặp sự cố giữa chừng, `review-import-job` cho phép reset các mục `failed` / `processing` về `pending` và chạy tiếp mà không mất kết quả đã xong hay tạo dữ liệu trùng.

## 4. Thuật toán Spaced Repetition (FSRS)

`src/lib/fsrs.ts` triển khai FSRS v4.5 xác định theo các trạng thái `New (0)`, `Learning (1)`, `Review (2)`, `Relearning (3)` với 4 mức đánh giá: `Again (1 - Quên)`, `Hard (2 - Khó)`, `Good (3 - Nhớ)`, `Easy (4 - Dễ)`. Khi người dùng trả lời sai Quiz hoặc đánh dấu chưa thuộc, hệ thống tự động gọi RPC để đưa từ vào `review_schedules` với `next_review_at <= now()`.
