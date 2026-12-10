# FEATURE CHECKLIST — TOEIC Vocabulary AI

Cập nhật lần cuối sau khi hoàn tất triển khai mã nguồn, build production và kiểm thử tự động trên môi trường cục bộ.

## 1. Công nghệ & Kiến trúc
- [x] React 19 (`19.3.1`), TypeScript (`~5.8.3`), Vite (`8.4.2`)
- [x] Tailwind CSS v4 + shadcn/ui (Radix UI) + Lucide React + Recharts
- [x] React Router v7 + TanStack Query v5 + Zustand v5 + React Hook Form + Zod
- [x] Supabase JS Client + PostgreSQL Schema + RLS + Private Storage + Deno Edge Functions
- [x] PDF.js (`pdfjs-dist`) + OCR (`tesseract.js`) + Word (`mammoth`) + Excel/CSV (`xlsx`)
- [x] Vitest + React Testing Library + Playwright
- [x] Không dùng backend riêng (ASP.NET/Express/Firebase/MongoDB), không dùng LocalStorage làm DB

## 2. Giao diện & 26 Trang bắt buộc
- [x] Giao diện tiếng Việt, responsive mobile/tablet/desktop, Light Mode & Dark Mode
- [x] 1. Landing Page (`/`)
- [x] 2. Login (`/login`)
- [x] 3. Register (`/register`)
- [x] 4. Forgot Password (`/forgot-password`)
- [x] 5. Onboarding (`/onboarding`)
- [x] 6. Dashboard (`/dashboard`)
- [x] 7. Upload Document (`/upload`)
- [x] 8. Import Preview (`/import-preview`)
- [x] 9. Vocabulary Collections (`/collections`)
- [x] 10. Vocabulary Detail (`/vocabulary/:id`)
- [x] 11. Daily Learning (`/learn`)
- [x] 12. Flashcards (`/flashcards`)
- [x] 13. Listening Practice (`/listening`)
- [x] 14. Pronunciation Practice (`/pronunciation`)
- [x] 15. Quiz Center (`/quiz`)
- [x] 16. Smart Review (`/reviews`)
- [x] 17. AI Tutor (`/ai-tutor`)
- [x] 18. Learning Analytics (`/analytics`)
- [x] 19. Learning Calendar (`/calendar`)
- [x] 20. Favorite Words (`/favorites`)
- [x] 21. Profile Settings (`/settings`)
- [x] 22. Admin Dashboard (`/admin`)
- [x] 23. Admin Vocabulary Management (`/admin/vocabulary`)
- [x] 24. Admin User Management (`/admin/users`)
- [x] 25. AI Usage Monitoring (`/admin/ai-usage`)
- [x] 26. Not Found / Error Pages (`*`, `/error`, `ErrorBoundary`)

## 3. Nghiệp vụ cốt lõi
- [x] Upload PDF text, PDF scan (OCR), Word, Excel, CSV, TXT (hỗ trợ 1.250+ từ)
- [x] Phát hiện trùng lặp trong file & kho từ cá nhân, chuẩn hóa, chỉnh sửa trước khi lưu
- [x] Batch queue + checkpoint (`import_jobs`, `import_job_items`, `process-import`, `review-import-job`) + retry mục lỗi
- [x] AI Vocabulary Analysis kèm JSON Schema & Zod validation, lưu cache & tái phân tích
- [x] Daily Learning & FSRS v4.5 (`src/lib/fsrs.ts`) đồng bộ PostgreSQL qua `record_word_review`
- [x] Flashcards lật 3D (Anh→Việt, Việt→Anh, Nghe & đoán, Quên/Khó/Nhớ/Dễ, xáo trộn, lọc)
- [x] Azure TTS (`generate-speech`): giọng US/UK, tốc độ, lặp lại, cache private Storage
- [x] Thu âm WAV PCM 16kHz 16-bit mono & Azure Pronunciation Assessment (`assess-pronunciation`), không giả lập điểm
- [x] Quiz Center 9 dạng bài + tổng hợp ngày/tuần + đẩy từ sai vào Smart Review
- [x] AI Tutor (`ai-tutor`) kèm giới hạn lượt/ngày & ghi nhận chi phí vào `ai_usage_logs`
- [x] Analytics, Lịch học, Yêu thích, Xóa dữ liệu cá nhân & Admin

## 4. Xác minh tích hợp Live API & Hạ tầng bên ngoài
- [ ] **BLOCKED (Live Supabase Cloud / Docker)**: Chưa có `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` và Docker Desktop Engine chưa chạy trên máy nên chưa thực thi `supabase db push` và test kết nối live PostgreSQL RLS giữa 2 tài khoản thật.
- [ ] **BLOCKED (Live OpenAI API)**: Chưa có `OPENAI_API_KEY` để xác minh live call của `analyze-vocabulary`, `process-import`, `generate-examples`, `generate-quiz`, `ai-tutor`.
- [ ] **BLOCKED (Live Azure AI Speech)**: Chưa có `AZURE_SPEECH_KEY` / `AZURE_SPEECH_REGION` để xác minh live TTS và Pronunciation Assessment trên endpoint Microsoft Azure.
- [ ] **BLOCKED (Production Vercel Deploy)**: Chưa có token/tài khoản Vercel để triển khai production URL.
