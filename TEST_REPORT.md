# TEST REPORT — TOEIC Vocabulary AI

Báo cáo kiểm thử tổng hợp từ các lần chạy thực tế sau chỉnh sửa mã nguồn cuối cùng.

## 1. Tóm tắt kết quả kiểm tra cục bộ

| Hạng mục | Lệnh chạy | Kết quả quan sát | Ghi chú |
| --- | --- | --- | --- |
| TypeScript Check | `npm run typecheck` | **PASS** (0 errors) | Chạy `tsc --noEmit` |
| ESLint | `npm run lint` | **PASS** (0 errors, 1 warning) | 1 warning `react-refresh/only-export-components` ở `src/components/ui/button.tsx` |
| Production Build | `npm run build` | **PASS** (2.30s) | `tsc -b && vite build`, xuất `dist/` đầy đủ chunks |
| Unit & Integration (Vitest) | `npm test` | **PASS** (7 files, 26/26 tests, 8.16s) | Dùng mock adapter cho Supabase/PDF.js/Tesseract trong môi trường JSdom |
| End-to-End (Playwright) | `npm run test:e2e` | **PASS** (3/3 tests, 41.8s) | Chạy trên `vite preview` thật (`127.0.0.1:4173`) bằng Edge/Chromium |
| UI Hygiene Static Lint | `taste-skill/scripts/lint.mjs --app src` | **PASS** (0 FAIL, 7 WARN, 67 files) | Không có pattern bị cấm (gradient/slop/violet/lorem/emoji) |

---

## 2. Chi tiết các ca kiểm thử đã pass (Automated Tests)

### A. Unit Tests (`tests/unit/`)
1. `tests/unit/fsrs.test.ts` (3/3 PASS):
   - Tính khoảng thời gian FSRS qua 4 mức (`Again`, `Hard`, `Good`, `Easy`).
   - Tăng stability qua các lần ôn thành công và đưa về `Relearning` khi quên (`Again`).
   - Tính đường cong retrievability và hiển thị nhãn tiếng Việt.
2. `tests/unit/document-parser.test.ts` (7/7 PASS):
   - Tách 1.250 từ TOEIC từ TXT, chuẩn hóa và phát hiện từ trùng lặp.
   - Parse tiêu đề cột từ ma trận Excel/CSV.
   - Đọc file `.xlsx` thật qua SheetJS buffer.
   - Từ chối định dạng file không hợp lệ.
   - Đọc PDF có lớp văn bản và kích hoạt fallback OCR (`tesseract.js`) cho PDF scan (sử dụng mock adapter cho `pdfjs-dist` và `tesseract.js` trong JSdom).
   - Parse định dạng bảng 5 cột PDF MochiMochi (gồm cả từ mượn có dấu như `entrée`) và kiểm tra toàn vẹn bộ `public/data/1000-toeic-mochimochi.csv` (1.000 dòng / 999 từ chuẩn hóa duy nhất) + `supabase/migrations/0005_seed_1000_toeic_words.sql`.
3. `tests/unit/audio-recorder.test.ts` (2/2 PASS):
   - Tạo header RIFF/WAVE PCM 16kHz 16-bit mono hợp lệ chuẩn Azure Speech.
   - Resample âm thanh từ 48kHz về 16kHz.
4. `tests/unit/schemas.test.ts` (2/2 PASS):
   - Xác thực dữ liệu AI nhiều nghĩa/nhiều loại từ hợp lệ theo `AiVocabularyAnalysisSchema`.
   - Từ chối payload AI sai schema hoặc thiếu trường bắt buộc.

### B. Integration & RLS Contract Tests (`tests/integration/`)
5. `tests/integration/rls-and-database.test.ts` (5/5 PASS):
   - Kiểm tra 27 bảng trong `0001_initial_schema.sql` đều được bật `ENABLE ROW LEVEL SECURITY` trong `0002_rls_and_storage.sql`.
   - Kiểm tra 3 Storage bucket (`documents`, `user-recordings`, `tts-cache`) đều `public = false` và ràng buộc thư mục `auth.uid()::text`.
   - Kiểm tra trigger chống tự nâng quyền `prevent_privileged_profile_updates` và RPC transaction (`create_import_batch_transaction`, `record_word_review`, `complete_quiz_attempt`, `get_user_dashboard_metrics`).
   - Mô phỏng tách biệt dữ liệu giữa 2 tài khoản (`account-a-uuid` vs `account-b-uuid`) qua mock RLS simulator.
   - Kiểm tra 8 Edge Functions đều gọi `requireAuthenticatedUser`, `buildCorsHeaders` và không rò rỉ biến `VITE_` hoặc secret cứng.
6. `tests/integration/edge-functions-and-flows.test.tsx` (3/3 PASS, mock Supabase adapter):
   - Import 1.250 từ bị ngắt giữa chừng (`partial_failed`), reset mục lỗi và thử lại mà không tạo trùng phần đã hoàn thành.
   - Lưu tiến độ FSRS và nộp bài Quiz qua RPC, đưa từ sai về Smart Review.
   - Trả lỗi chính xác khi Azure Speech chưa cấu hình / lỗi, không giả lập điểm phát âm trên giao diện `PronunciationRecorder`.
7. `tests/integration/pages-and-auth-flows.test.tsx` (4/4 PASS, mock Supabase adapter):
   - Học từ mới trên `DailyLearningPage`, lưu tiến độ RPC, chuyển đổi giữa 2 tài khoản A và B không lẫn dữ liệu.
   - Lật thẻ `FlashcardsPage` và chấm điểm FSRS.
   - Tạo và nộp bài trên `QuizCenterPage`, hiển thị điểm chấm và giải thích.
   - Ôn tập từ đến hạn trên `SmartReviewPage`.

### C. End-to-End Tests (`tests/e2e/app.spec.ts` — 3/3 PASS)
- Kiểm tra Landing Page trên production preview (`http://127.0.0.1:4173`), chuyển tab tương tác, đổi Light/Dark mode, validation form Login/Register/Forgot Password, trang 404.
- Kiểm tra responsive mobile `390x844` không tràn ngang.
- Kiểm tra `ProtectedRoute` chặn `/dashboard` và `/admin`, hiển thị thông báo thiếu cấu hình Supabase trung thực khi chưa có `.env.local`.

---

## 3. Phân biệt Kiểm thử Giả lập vs Live API (`BLOCKED`)

Các kiểm thử tự động ở mục 2 sử dụng **mock adapter** để xác minh logic, giao diện, hợp đồng schema và phân quyền tầng client/SQL. Các bài kiểm thử **tích hợp Live API thực tế** hiện ở trạng thái **`BLOCKED`** do môi trường không có credentials và Docker Desktop Engine chưa chạy:

- **BLOCKED — Live Supabase Auth + PostgreSQL RLS + Storage**: Cần chạy `npx supabase db push` và cấu hình `.env.local` để thử nghiệm đăng ký 2 tài khoản thật, upload file lên bucket thật và kiểm tra cross-account RLS trực tiếp trên PostgreSQL.
- **BLOCKED — Live OpenAI API**: Cần `OPENAI_API_KEY` trong Supabase Secrets để xác minh phân tích từ vựng, AI Tutor và tạo quiz trực tiếp từ OpenAI.
- **BLOCKED — Live Azure AI Speech**: Cần `AZURE_SPEECH_KEY` và `AZURE_SPEECH_REGION` để xác minh sinh file MP3 từ Azure TTS và chấm điểm WAV 16kHz thật qua Azure Pronunciation Assessment.
