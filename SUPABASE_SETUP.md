# Hướng dẫn cài đặt & kết nối Supabase

## 1. Yêu cầu tiên quyết

- Node.js `>= 22.x` và npm `>= 10.x`
- Tài khoản [Supabase](https://supabase.com/) (hoặc Supabase CLI + Docker Desktop cho local development)
- API Key của OpenAI (`OPENAI_API_KEY`)
- Resource Azure AI Speech (`AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`)

## 2. Cài đặt Dependencies Frontend

```bash
npm install
```

## 3. Khởi tạo Project Supabase & Chạy Migrations

### Cách A: Kết nối Supabase Cloud Project

1. Tạo project mới trên Supabase Dashboard.
2. Cài Supabase CLI (nếu chưa có): `npm install -g supabase` hoặc dùng `npx supabase`.
3. Đăng nhập và liên kết project:
   ```bash
   npx supabase login
   npx supabase link --project-ref <YOUR_PROJECT_REF>
   ```
4. Đẩy toàn bộ 4 migration SQL lên PostgreSQL:
   ```bash
   npx supabase db push
   ```
   Các file chạy theo thứ tự:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_and_storage.sql`
   - `supabase/migrations/0003_functions_and_triggers.sql`
   - `supabase/migrations/0004_batch_import_rpc.sql`
   - `supabase/migrations/0005_seed_1000_toeic_words.sql` (nạp sẵn 1.000 từ vựng TOEIC MochiMochi vào bộ từ hệ thống)

### Cách B: Chạy Supabase Local (cần Docker Desktop đang bật)

```bash
npx supabase start
npx supabase db reset
```

## 4. Cấu hình Authentication

Trong **Supabase Dashboard → Authentication → Providers → Email**:
- Bật **Email provider**.
- Cấu hình **Site URL** (ví dụ `http://localhost:5173` khi dev, hoặc URL Vercel khi production).
- Thêm **Redirect URLs**: `http://localhost:5173/**`, `https://your-domain.vercel.app/**`.

## 5. Kiểm tra Storage Buckets

Migration `0002_rls_and_storage.sql` tự động tạo 3 bucket riêng tư (`public = false`):
- `documents` (giới hạn 25 MB: PDF, DOCX, DOC, XLSX, XLS, CSV, TXT)
- `user-recordings` (giới hạn 10 MB: WAV, WEBM, OGG, MP3)
- `tts-cache` (giới hạn 5 MB: MP3, WAV, OGG)

## 6. Cấu hình Edge Function Secrets & Deploy Functions

Tuyệt đối không đưa API Key vào `.env.local` với tiền tố `VITE_`. Thiết lập secrets trực tiếp trên Supabase:

```bash
npx supabase secrets set \
  OPENAI_API_KEY="sk-..." \
  OPENAI_MODEL="gpt-4o-mini" \
  AZURE_SPEECH_KEY="..." \
  AZURE_SPEECH_REGION="southeastasia" \
  AI_DAILY_TUTOR_LIMIT="50" \
  ALLOWED_ORIGIN="http://localhost:5173,https://your-domain.vercel.app"
```

Deploy toàn bộ 8 Edge Functions:

```bash
npx supabase functions deploy analyze-vocabulary
npx supabase functions deploy process-import
npx supabase functions deploy generate-examples
npx supabase functions deploy generate-speech
npx supabase functions deploy assess-pronunciation
npx supabase functions deploy ai-tutor
npx supabase functions deploy generate-quiz
npx supabase functions deploy review-import-job
```

## 7. Cấu hình biến môi trường Frontend & Chạy ứng dụng

Tạo `.env.local` từ `.env.example`:

```env
VITE_SUPABASE_URL=https://<YOUR_PROJECT_REF>.supabase.co
VITE_SUPABASE_ANON_KEY=<YOUR_SUPABASE_ANON_KEY>
VITE_APP_NAME=TOEIC Vocabulary AI
VITE_APP_URL=http://localhost:5173
```

Chạy ứng dụng:

```bash
npm run dev
```

## 8. Tạo tài khoản Admin đầu tiên

Sau khi đăng ký một tài khoản qua trang `/register`, chạy câu lệnh SQL trong **Supabase SQL Editor** để cấp quyền admin cho tài khoản đó:

```sql
UPDATE public.profiles
SET role = 'admin'
WHERE email = 'admin@your-domain.com';
```
