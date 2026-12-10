# TOEIC Vocabulary AI

Nền tảng học từ vựng TOEIC toàn diện được xây dựng bằng **React 19 + TypeScript + Vite + Tailwind CSS + shadcn/ui + Supabase + OpenAI API + Azure AI Speech**.

## Tính năng cốt lõi

- **Upload & Phân tích 1.250+ từ TOEIC**: Hỗ trợ PDF có lớp văn bản (`pdfjs-dist`), PDF dạng scan (`tesseract.js` OCR), Word (`.docx` qua `mammoth`), Excel/CSV (`xlsx`), và TXT.
- **Batch Queue & Checkpoint an toàn**: Không nén 1.250 từ vào một request đơn lẻ. Tự động tách dòng, chuẩn hóa, phát hiện trùng lặp, hiển thị bản xem trước cho phép chỉnh sửa, chia batch 15 từ, lưu trạng thái từng từ trong `import_job_items` và hỗ trợ thử lại riêng các mục lỗi.
- **Phân tích AI chuẩn Schema**: Phiên âm IPA (Anh-Mỹ / Anh-Anh), đa nghĩa, đa loại từ, biến thể phát âm theo từ loại, ngữ pháp, collocations, từ đồng/trái nghĩa, Word Family, ví dụ TOEIC Part 1–7, chủ đề, độ khó và lỗi thường gặp (xác thực bằng JSON Schema & Zod).
- **Học từ hằng ngày & Flashcards 3D**: Lộ trình cá nhân hóa theo mục tiêu TOEIC 300–990 và ngày thi; Flashcard lật 3D (Anh→Việt, Việt→Anh, Nghe & đoán) gắn thuật toán FSRS v4.5.
- **Phát âm chuẩn Azure TTS & Chấm phát âm Azure AI Speech**:
  - Nghe mẫu Anh-Mỹ / Anh-Anh, điều chỉnh tốc độ `0.6x–1.5x`, phát lặp lại, cache âm thanh trên private Storage.
  - Thu âm trực tiếp từ micro chuẩn **WAV PCM 16kHz 16-bit mono**, hiển thị waveform thời gian thực, kiểm tra mức âm lượng và chấm điểm thực tế (Accuracy, Fluency, Completeness, Prosody khi được hỗ trợ, chi tiết từng từ & từng âm vị), hướng dẫn sửa lỗi bằng tiếng Việt và lưu lịch sử trên Supabase.
- **Quiz Center 9 dạng bài & Smart Review (FSRS)**: Multiple Choice, Listening, Fill in the Blank, Matching, Sentence Completion, Dictation, Grammar Vocabulary, Synonym, TOEIC Context; tự động đưa từ làm sai vào hàng đợi ôn tập Smart Review.
- **Gia sư AI Tutor**: Giải thích nghĩa, ngữ pháp, so sánh từ dễ nhầm, tạo ví dụ & hội thoại Part 3 qua Edge Function có giới hạn lượt dùng/ngày.
- **Analytics, Lịch học & Quản trị**: Biểu đồ 7/30 ngày (Recharts), chuỗi streak, lịch học theo tháng, quản lý từ vựng hệ thống, người dùng và giám sát chi phí AI (`ai_usage_logs`).

## Cấu trúc thư mục

```text
src/
  components/       # UI shadcn/ui, AppShell, SpeakButton, PronunciationRecorder
  features/auth/    # AuthContext & hooks
  lib/              # Supabase client, FSRS engine, Document/OCR parser, WAV recorder
  pages/            # Đầy đủ 26 màn hình (Public, Auth, App, Admin)
  schemas/          # Zod schemas cho form & AI responses
  services/         # Service layer gọi Supabase DB, RPC, Storage & Edge Functions
  stores/           # Zustand UI store
  styles/           # Tailwind v4 & design tokens (Light / Dark)
  types/            # TypeScript interfaces khớp PostgreSQL schema
supabase/
  migrations/       # 0001..0004 SQL schema, RLS, private Storage, triggers & RPCs
  functions/        # 8 Deno Edge Functions + _shared helpers
tests/
  unit/             # Unit tests (Vitest)
  integration/      # Integration, RLS & flow tests (Vitest + RTL)
  e2e/              # End-to-End tests (Playwright)
```

## Khởi chạy nhanh

Xem hướng dẫn chi tiết từng bước tại [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) và [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md).

```bash
npm install
cp .env.example .env.local
npm run dev
```

## Kiểm thử & Chất lượng mã nguồn

```bash
npm run typecheck
npm run lint
npm run build
npm test
npm run test:e2e
```
