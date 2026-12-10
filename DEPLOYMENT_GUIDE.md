# Hướng dẫn Build & Triển khai Production (Supabase + Vercel)

## 1. Kiểm tra trước khi Deploy

```bash
npm install
npm run typecheck
npm run lint
npm run build
npm test
```

## 2. Triển khai Backend trên Supabase

1. Đảm bảo đã liên kết project:
   ```bash
   npx supabase link --project-ref <YOUR_PROJECT_REF>
   ```
2. Đẩy toàn bộ migration lên PostgreSQL production:
   ```bash
   npx supabase db push
   ```
3. Thiết lập Edge Function Secrets (bao gồm URL production cho CORS):
   ```bash
   npx supabase secrets set \
     OPENAI_API_KEY="sk-..." \
     OPENAI_MODEL="gpt-4o-mini" \
     AZURE_SPEECH_KEY="..." \
     AZURE_SPEECH_REGION="southeastasia" \
     AI_DAILY_TUTOR_LIMIT="50" \
     ALLOWED_ORIGIN="https://your-app.vercel.app"
   ```
4. Deploy toàn bộ 8 Edge Functions:
   ```bash
   npx supabase functions deploy
   ```
5. Trong **Supabase Dashboard → Authentication → URL Configuration**, đặt:
   - **Site URL**: `https://your-app.vercel.app`
   - **Redirect URLs**: `https://your-app.vercel.app/**`

## 3. Triển khai Frontend lên Vercel

1. Kết nối repository GitHub với **Vercel**.
2. Cấu hình Build Settings:
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Cấu hình Environment Variables trên Vercel (chỉ các biến public `VITE_*`):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_APP_NAME=TOEIC Vocabulary AI`
   - `VITE_APP_URL=https://your-app.vercel.app`
4. Cấu hình SPA Fallback (`vercel.json`) để React Router không bị 404 khi F5 các route con (`/dashboard`, `/collections`, `/vocabulary/:id`, v.v.).

## 4. Lưu ý bảo mật Production

- Không bao giờ khai báo `SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, hoặc `AZURE_SPEECH_KEY` trên Vercel Environment Variables với tiền tố `VITE_`.
- Kiểm tra định kỳ `ai_usage_logs` trong màn hình **Giám sát AI Usage** (`/admin/ai-usage`) để theo dõi chi phí OpenAI & Azure Speech.
