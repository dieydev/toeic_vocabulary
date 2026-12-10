import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Loader2, MessageSquarePlus, Send } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/useAuth';
import { tutorService, type TutorMode } from '@/services/tutorService';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { SelectNative } from '@/components/ui/alert';
import { cn, formatDateTimeVi } from '@/lib/utils';

const TUTOR_MODES: Array<{ value: TutorMode; label: string }> = [
  { value: 'general', label: 'Hỏi đáp TOEIC tổng hợp' },
  { value: 'meaning', label: 'Giải thích nghĩa & sắc thái' },
  { value: 'grammar', label: 'Phân tích ngữ pháp Part 5/6' },
  { value: 'compare', label: 'So sánh từ dễ nhầm lẫn' },
  { value: 'examples', label: 'Tạo ví dụ ngữ cảnh TOEIC' },
  { value: 'mistake_explain', label: 'Giải thích đáp án sai' },
  { value: 'dialogue', label: 'Tạo hội thoại TOEIC Part 3' },
];

export function AiTutorPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedThreadId, setSelectedThreadId] = useState<string | undefined>(undefined);
  const [mode, setMode] = useState<TutorMode>('general');
  const [contextWord, setContextWord] = useState('');
  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);
  const [quota, setQuota] = useState<{ used: number; limit: number; remaining: number } | null>(null);

  const { data: threads = [] } = useQuery({
    queryKey: ['ai-tutor-threads', user?.id],
    queryFn: () => tutorService.listThreads(),
    enabled: Boolean(user?.id),
  });

  const { data: messages = [] } = useQuery({
    queryKey: ['ai-tutor-messages', selectedThreadId],
    queryFn: () => tutorService.getMessages(selectedThreadId!),
    enabled: Boolean(selectedThreadId),
  });

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || sending) return;
    setSending(true);
    try {
      const res = await tutorService.sendMessage({
        threadId: selectedThreadId,
        mode,
        message: prompt.trim(),
        contextWord: contextWord.trim() || undefined,
      });
      setSelectedThreadId(res.thread_id);
      setQuota(res.quota);
      setPrompt('');
      await queryClient.invalidateQueries({ queryKey: ['ai-tutor-threads', user?.id] });
      await queryClient.invalidateQueries({ queryKey: ['ai-tutor-messages', res.thread_id] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'AI Tutor không thể phản hồi lúc này.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Gia sư AI Tutor TOEIC</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Xử lý hoàn toàn qua Supabase Edge Function <code>ai-tutor</code>, bảo mật API key và
            giới hạn lượt dùng theo ngày.
          </p>
        </div>
        {quota && (
          <Badge variant="outline" className="num">
            Hôm nay còn {quota.remaining}/{quota.limit} lượt
          </Badge>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Thread list */}
        <Card className="lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Cuộc trò chuyện</CardTitle>
              <CardDescription>Lịch sử hỏi đáp của riêng bạn</CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedThreadId(undefined)}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              Mới
            </Button>
          </CardHeader>
          <CardContent className="space-y-1.5 max-h-[480px] overflow-y-auto">
            {threads.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-4 text-center">
                Chưa có cuộc trò chuyện nào. Hãy đặt câu hỏi cho Gia sư AI.
              </p>
            ) : (
              threads.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedThreadId(t.id)}
                  className={cn(
                    'w-full text-left rounded-md p-2.5 text-xs transition-colors cursor-pointer',
                    selectedThreadId === t.id
                      ? 'bg-[var(--active)] font-medium text-[var(--text)]'
                      : 'hover:bg-[var(--raised)] text-[var(--muted)]',
                  )}
                >
                  <p className="truncate font-medium text-[var(--text)]">{t.title}</p>
                  <p className="text-[11px] text-[var(--faint)] mt-0.5">
                    {t.mode} · {formatDateTimeVi(t.updated_at)}
                  </p>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {/* Chat pane */}
        <Card className="lg:col-span-8">
          <CardHeader className="border-b border-[var(--rule)]">
            <div className="grid gap-3 sm:grid-cols-2">
              <SelectNative
                value={mode}
                onChange={(e) => setMode(e.target.value as TutorMode)}
                aria-label="Chế độ Gia sư AI"
              >
                {TUTOR_MODES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </SelectNative>
              <Input
                value={contextWord}
                onChange={(e) => setContextWord(e.target.value)}
                placeholder="Từ vựng trọng tâm (tùy chọn, vd: reimburse)"
              />
            </div>
          </CardHeader>

          <CardContent className="pt-4 space-y-4">
            <div className="h-[360px] overflow-y-auto space-y-3 pr-1">
              {!selectedThreadId || messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-sm text-[var(--muted)] px-6 space-y-2">
                  <Bot className="h-8 w-8 text-[var(--accent)]" />
                  <p className="font-medium text-[var(--text)]">Sẵn sàng giải đáp mọi câu hỏi TOEIC</p>
                  <p className="text-xs">
                    Ví dụ: &ldquo;Phân biệt complement và compliment trong đề thi TOEIC&rdquo; hoặc
                    &ldquo;Tạo đoạn hội thoại Part 3 dùng từ negotiate và deadline&rdquo;.
                  </p>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      'rounded-[var(--radius-card)] p-3.5 text-sm whitespace-pre-wrap',
                      m.role === 'user'
                        ? 'ml-8 bg-[var(--accent-soft)] text-[var(--text)]'
                        : 'mr-8 border border-[var(--border)] bg-[var(--ground)]',
                    )}
                  >
                    <p className="text-[11px] font-medium text-[var(--muted)] mb-1">
                      {m.role === 'user' ? 'Bạn' : 'AI Tutor'}
                    </p>
                    {m.content}
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSend} className="space-y-2 border-t border-[var(--rule)] pt-3">
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Nhập câu hỏi về nghĩa từ, ngữ pháp, cách dùng hoặc đoạn hội thoại TOEIC..."
                className="min-h-[76px]"
              />
              <div className="flex justify-end">
                <Button type="submit" variant="accent" disabled={sending || !prompt.trim()}>
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Gửi câu hỏi
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
