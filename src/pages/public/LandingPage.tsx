import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, FileSpreadsheet, Headphones, Mic, RefreshCw } from 'lucide-react';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type PreviewTab = 'import' | 'pronunciation' | 'fsrs';

export function LandingPage() {
  const [activeTab, setActiveTab] = useState<PreviewTab>('import');

  return (
    <div className="min-h-svh bg-[var(--ground)] text-[var(--text)] flex flex-col">
      <PublicHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-6 space-y-6">
              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-semibold tracking-tight leading-[1.06]">
                Học 1.250 từ TOEIC
                <br />
                thành phản xạ thật.
              </h1>
              <p className="text-base sm:text-lg text-[var(--muted)] max-w-xl leading-relaxed">
                Tải lên giáo trình PDF, Word, Excel hoặc CSV của riêng bạn. Hệ thống tự động
                trích xuất, phân tích ngữ cảnh TOEIC bằng AI, chấm phát âm từng âm vị qua Azure
                Speech và lên lịch ôn tập theo thuật toán FSRS.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link to="/register" className={buttonVariants({ variant: 'accent', size: 'lg' })}>
                  Tạo lộ trình học ngay
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/login" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                  Đăng nhập tài khoản
                </Link>
              </div>
              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-[var(--border)] max-w-lg">
                <div>
                  <p className="text-xl font-semibold num">PDF · OCR</p>
                  <p className="text-xs text-[var(--muted)] mt-0.5">Đọc tài liệu văn bản &amp; bản scan</p>
                </div>
                <div>
                  <p className="text-xl font-semibold num">Azure AI</p>
                  <p className="text-xs text-[var(--muted)] mt-0.5">TTS Anh-Mỹ, Anh-Anh &amp; chấm âm vị</p>
                </div>
                <div>
                  <p className="text-xl font-semibold num">FSRS v4.5</p>
                  <p className="text-xs text-[var(--muted)] mt-0.5">Lặp lại ngắt quãng đồng bộ</p>
                </div>
              </div>
            </div>

            {/* Live interactive workspace fragment */}
            <div
              data-ui="product-preview"
              className="lg:col-span-6 rounded-[var(--radius-sheet)] border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rule)] pb-3">
                <span className="text-sm font-semibold">Mô phỏng quy trình học thực tế</span>
                <div className="inline-flex rounded-[var(--radius-control)] bg-[var(--raised)] p-0.5">
                  {[
                    { id: 'import', label: 'Import 1.250 từ' },
                    { id: 'pronunciation', label: 'Chấm phát âm' },
                    { id: 'fsrs', label: 'Ôn tập FSRS' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id as PreviewTab)}
                      className={cn(
                        'rounded px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors',
                        activeTab === tab.id
                          ? 'bg-[var(--surface)] text-[var(--text)]'
                          : 'text-[var(--muted)] hover:text-[var(--text)]',
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {activeTab === 'import' && (
                <div className="mt-4 space-y-4">
                  <div className="flex items-center justify-between rounded-md border border-[var(--border)] p-3">
                    <div>
                      <p className="text-sm font-medium">600-Essential-TOEIC-Words.pdf</p>
                      <p className="text-xs text-[var(--muted)]">
                        PDF text · Tách 1.250 mục · Chia 84 batch nhỏ (15 từ/batch)
                      </p>
                    </div>
                    <Badge variant="accent">Checkpoint an toàn</Badge>
                  </div>
                  <div className="rounded-md border border-[var(--border)] overflow-hidden">
                    <div className="grid grid-cols-12 bg-[var(--raised)] px-3 py-2 text-xs font-medium text-[var(--muted)]">
                      <span className="col-span-3">Từ vựng</span>
                      <span className="col-span-3">IPA (US)</span>
                      <span className="col-span-4">Nghĩa TOEIC</span>
                      <span className="col-span-2 text-right">Loại từ</span>
                    </div>
                    {[
                      { w: 'negotiate', ipa: '/nəˈɡoʊ.ʃi.eɪt/', vi: 'đàm phán, thương lượng', pos: 'verb' },
                      { w: 'reimburse', ipa: '/ˌriː.ɪmˈbɜːrs/', vi: 'hoàn trả chi phí', pos: 'verb' },
                      { w: 'compliance', ipa: '/kəmˈplaɪ.əns/', vi: 'sự tuân thủ quy định', pos: 'noun' },
                    ].map((row) => (
                      <div
                        key={row.w}
                        className="grid grid-cols-12 items-center border-t border-[var(--rule)] px-3 py-2.5 text-xs"
                      >
                        <span className="col-span-3 font-semibold">{row.w}</span>
                        <span className="col-span-3 font-ipa text-[var(--muted)]">{row.ipa}</span>
                        <span className="col-span-4">{row.vi}</span>
                        <span className="col-span-2 text-right text-[var(--muted)]">{row.pos}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'pronunciation' && (
                <div className="mt-4 space-y-4">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <p className="text-xs text-[var(--muted)]">Mẫu chuẩn đối chiếu Azure Speech</p>
                      <p className="text-lg font-semibold mt-0.5">
                        reimburse <span className="font-ipa text-sm font-normal text-[var(--muted)]">/ˌriː.ɪmˈbɜːrs/</span>
                      </p>
                    </div>
                    <Badge variant="positive">WAV PCM 16kHz</Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-md border border-[var(--border)] p-3">
                      <span className="text-[var(--muted)]">Chỉ số đánh giá thực tế</span>
                      <p className="mt-1 font-medium">Accuracy · Fluency · Completeness · Prosody</p>
                    </div>
                    <div className="rounded-md border border-[var(--border)] p-3">
                      <span className="text-[var(--muted)]">Phản hồi AI tiếng Việt</span>
                      <p className="mt-1 font-medium">Chỉ rõ âm vị phát sai và cách đặt khẩu hình</p>
                    </div>
                  </div>
                  <p className="text-xs text-[var(--muted)]">
                    Bản ghi âm của bạn được lưu tại Storage riêng tư theo user ID và có thể xóa bất cứ lúc nào.
                  </p>
                </div>
              )}

              {activeTab === 'fsrs' && (
                <div className="mt-4 space-y-4">
                  <p className="text-sm text-[var(--muted)]">
                    Mỗi lượt đánh giá trên Flashcard hoặc Daily Learning cập nhật trực tiếp trạng thái
                    Stability &amp; Difficulty trên Supabase PostgreSQL.
                  </p>
                  <div className="grid grid-cols-4 gap-2 text-center text-xs">
                    {[
                      { label: 'Quên', hint: '10 phút', cls: 'border-[var(--negative)]/40 text-[var(--negative)]' },
                      { label: 'Khó', hint: '1 ngày', cls: 'border-[var(--warning)]/40 text-[var(--warning)]' },
                      { label: 'Nhớ', hint: '3–6 ngày', cls: 'border-[var(--accent)]/40 text-[var(--accent)]' },
                      { label: 'Dễ', hint: '14+ ngày', cls: 'border-[var(--positive)]/40 text-[var(--positive)]' },
                    ].map((btn) => (
                      <div key={btn.label} className={cn('rounded-md border p-3', btn.cls)}>
                        <p className="font-semibold">{btn.label}</p>
                        <p className="mt-1 text-[var(--muted)] num">{btn.hint}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Pipeline Section */}
        <section id="quy-trinh" className="border-t border-[var(--border)] bg-[var(--surface)] py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                Xử lý trọn vẹn bộ tài liệu 1.250 từ TOEIC
              </h2>
              <p className="text-sm sm:text-base text-[var(--muted)] mt-2">
                Không nén toàn bộ 1.250 từ vào một yêu cầu đơn lẻ. Hệ thống chia batch có
                checkpoint, chống trùng lặp và cho phép thử lại riêng từng từ lỗi.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  icon: FileSpreadsheet,
                  title: 'Đọc đa định dạng & OCR',
                  desc: 'Hỗ trợ PDF có lớp văn bản, PDF scan qua Tesseract OCR, Word (.docx), Excel (.xlsx/.xls), CSV và TXT.',
                },
                {
                  icon: CheckCircle2,
                  title: 'Chuẩn hóa & Xem trước',
                  desc: 'Phát hiện trùng trong file và trùng với kho từ cá nhân, cho phép chỉnh sửa trước khi gửi phân tích AI.',
                },
                {
                  icon: Headphones,
                  title: 'Nghe chuẩn Anh-Mỹ & Anh-Anh',
                  desc: 'Azure Text-to-Speech tạo phát âm theo loại từ, tốc độ tùy chỉnh và cache âm thanh trên Supabase Storage.',
                },
                {
                  icon: Mic,
                  title: 'Thu âm & Ôn tập thông minh',
                  desc: 'Chấm phát âm thực tế 0–100, tự động gom từ sai quiz hoặc phát âm yếu vào lịch ôn FSRS.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--ground)] p-5 space-y-2.5"
                  >
                    <Icon className="h-5 w-5 text-[var(--accent)]" />
                    <h3 className="text-base font-semibold">{item.title}</h3>
                    <p className="text-sm text-[var(--muted)] leading-relaxed">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Feature Deep Dive */}
        <section id="tinh-nang" className="border-t border-[var(--border)] py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 grid gap-10 lg:grid-cols-2 items-center">
            <div className="space-y-4">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                Đầy đủ công cụ luyện tập trong một không gian thống nhất
              </h2>
              <p className="text-sm sm:text-base text-[var(--muted)] leading-relaxed">
                Mọi tiến độ học hằng ngày, thẻ Flashcard, 9 chế độ Quiz TOEIC, lịch sử thu âm và
                hội thoại Gia sư AI Tutor đều được lưu trực tiếp trên Supabase PostgreSQL với bảo
                mật Row Level Security tách biệt từng tài khoản.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link to="/register" className={buttonVariants({ variant: 'default' })}>
                  Đăng ký học miễn phí
                </Link>
              </div>
            </div>

            <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--rule)]">
              {[
                {
                  label: 'Học từ vựng hằng ngày',
                  detail: 'Tự động chia lộ trình theo mục tiêu TOEIC 300–990 và ngày thi dự kiến.',
                },
                {
                  label: 'Quiz Center 9 dạng bài',
                  detail: 'Multiple Choice, Listening, Fill in the Blank, Dictation, Matching, Synonym, TOEIC Context.',
                },
                {
                  label: 'AI Tutor bảo mật API Key',
                  detail: 'Giải thích ngữ pháp, so sánh từ dễ nhầm, tạo hội thoại Part 3 qua Edge Function.',
                },
                {
                  label: 'Thống kê & Lịch học thực tế',
                  detail: 'Biểu đồ 7 ngày / 30 ngày, chuỗi streak, chủ đề mạnh/yếu và dự báo ngày hoàn thành.',
                },
              ].map((row) => (
                <div key={row.label} className="p-4 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold">{row.label}</p>
                    <p className="text-xs text-[var(--muted)] mt-0.5">{row.detail}</p>
                  </div>
                  <RefreshCw className="h-4 w-4 text-[var(--muted)] shrink-0 mt-0.5" />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="cau-hoi" className="border-t border-[var(--border)] bg-[var(--surface)] py-16">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 space-y-6">
            <h2 className="text-2xl font-semibold tracking-tight">Câu hỏi thường gặp</h2>
            <div className="divide-y divide-[var(--rule)] border border-[var(--border)] rounded-[var(--radius-card)] bg-[var(--ground)]">
              {[
                {
                  q: 'Dữ liệu file 1.250 từ tôi tải lên có bị chia sẻ cho người khác không?',
                  a: 'Không. Toàn bộ file lưu trong bucket private theo thư mục user ID và mọi bảng dữ liệu cá nhân được bảo vệ bởi PostgreSQL Row Level Security.',
                },
                {
                  q: 'Nếu quá trình phân tích 1.250 từ bị gián đoạn giữa chừng thì sao?',
                  a: 'Trạng thái từng từ được lưu checkpoint trong bảng import_job_items. Bạn chỉ cần nhấn Thử lại các từ lỗi mà không bị mất kết quả đã xong hoặc tạo trùng từ.',
                },
                {
                  q: 'Chấm điểm phát âm có sử dụng số liệu giả lập khi mất kết nối không?',
                  a: 'Tuyệt đối không. Nếu Azure AI Speech chưa được cấu hình hoặc gặp sự cố, hệ thống thông báo chính xác trạng thái lỗi và không tự tạo điểm.',
                },
              ].map((item) => (
                <div key={item.q} className="p-5 space-y-1.5">
                  <h3 className="text-sm font-semibold">{item.q}</h3>
                  <p className="text-sm text-[var(--muted)]">{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--ground)] py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--muted)]">
          <span>TOEIC Vocabulary AI — React · TypeScript · Supabase · Azure AI Speech · OpenAI</span>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-[var(--text)]">
              Đăng nhập
            </Link>
            <Link to="/register" className="hover:text-[var(--text)]">
              Đăng ký
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
