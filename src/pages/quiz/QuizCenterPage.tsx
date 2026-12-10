import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Play, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/useAuth';
import { vocabularyService } from '@/services/vocabularyService';
import { quizService } from '@/services/quizService';
import { SpeakButton } from '@/components/vocabulary/SpeakButton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { SelectNative } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTimeVi } from '@/lib/utils';
import type { Quiz, QuizQuestion, QuizType } from '@/types/database';

const QUIZ_MODES: Array<{ value: QuizType; label: string }> = [
  { value: 'multiple_choice', label: 'Multiple Choice (Trắc nghiệm nghĩa)' },
  { value: 'listening', label: 'Listening Quiz (Nghe chọn đáp án)' },
  { value: 'fill_blank', label: 'Fill in the Blank (Điền từ vào chỗ trống)' },
  { value: 'matching', label: 'Matching (Ghép từ & nghĩa)' },
  { value: 'sentence_completion', label: 'Sentence Completion (Hoàn thành câu)' },
  { value: 'dictation', label: 'Dictation (Nghe & viết chính tả)' },
  { value: 'grammar_vocab', label: 'Grammar Vocabulary (Ngữ pháp Part 5)' },
  { value: 'synonym', label: 'Synonym Quiz (Từ đồng nghĩa)' },
  { value: 'toeic_context', label: 'TOEIC Context Quiz (Ngữ cảnh công sở)' },
  { value: 'mixed', label: 'Tổng hợp tất cả dạng bài' },
];

export function QuizCenterPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [collectionId, setCollectionId] = useState('');
  const [quizType, setQuizType] = useState<QuizType>('multiple_choice');
  const [questionCount, setQuestionCount] = useState(10);
  const [periodScope, setPeriodScope] = useState<'custom' | 'daily' | 'weekly'>('custom');
  const [generating, setGenerating] = useState(false);

  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [startedAt, setStartedAt] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [gradedResult, setGradedResult] = useState<{
    score: number;
    correct_count: number;
    total_questions: number;
    wrong_vocabulary_ids: string[];
    results: Array<{
      question_id: string;
      vocabulary_id: string | null;
      user_answer: string;
      correct_answer: string;
      is_correct: boolean;
      explanation: string;
    }>;
  } | null>(null);

  const { data: collections = [] } = useQuery({
    queryKey: ['collections', user?.id],
    queryFn: () => vocabularyService.listCollections(),
    enabled: Boolean(user?.id),
  });

  const { data: attempts = [] } = useQuery({
    queryKey: ['quiz-attempts', user?.id],
    queryFn: () => quizService.listQuizAttempts(),
    enabled: Boolean(user?.id),
  });

  const [referenceTs] = useState(() => Date.now());

  const dailySummary = useMemo(() => {
    const today = new Date(referenceTs).toISOString().slice(0, 10);
    const todayList = attempts.filter((a) => a.completed_at.slice(0, 10) === today);
    const avg =
      todayList.length > 0
        ? Math.round(todayList.reduce((s, a) => s + Number(a.score), 0) / todayList.length)
        : null;
    return { count: todayList.length, avg };
  }, [attempts, referenceTs]);

  const weeklySummary = useMemo(() => {
    const weekAgo = referenceTs - 7 * 86_400_000;
    const weekList = attempts.filter((a) => new Date(a.completed_at).getTime() >= weekAgo);
    const avg =
      weekList.length > 0
        ? Math.round(weekList.reduce((s, a) => s + Number(a.score), 0) / weekList.length)
        : null;
    return { count: weekList.length, avg };
  }, [attempts, referenceTs]);

  const handleStartQuiz = async () => {
    setGenerating(true);
    setGradedResult(null);
    setAnswers({});
    try {
      const res = await quizService.generateQuiz({
        collectionId: collectionId || undefined,
        quizType,
        questionCount,
        periodScope,
        useAi: true,
      });
      setActiveQuiz(res.quiz);
      setQuestions(res.questions);
      setStartedAt(Date.now());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể tạo bài kiểm tra.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz) return;
    setSubmitting(true);
    try {
      const durationSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      const payload = questions.map((q) => ({
        question_id: q.id,
        answer: answers[q.id] ?? '',
      }));
      const res = await quizService.submitQuizAttempt({
        quizId: activeQuiz.id,
        answers: payload,
        durationSeconds,
      });
      setGradedResult(res);
      await queryClient.invalidateQueries({ queryKey: ['quiz-attempts', user?.id] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      toast.success(`Hoàn thành bài kiểm tra: ${res.score}/100 điểm.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể chấm điểm bài thi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Trung tâm kiểm tra (Quiz Center)</h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          9 dạng câu hỏi TOEIC thực chiến. Các từ trả lời sai được tự động đưa vào danh sách ôn tập
          Smart Review.
        </p>
      </div>

      {/* Daily & Weekly summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">Bài làm hôm nay</p>
          <p className="text-2xl font-medium num mt-1">{dailySummary.count}</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">Điểm TB cuối ngày</p>
          <p className="text-2xl font-medium num mt-1">
            {dailySummary.avg !== null ? `${dailySummary.avg}%` : '—'}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">Bài làm 7 ngày</p>
          <p className="text-2xl font-medium num mt-1">{weeklySummary.count}</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">Điểm TB cuối tuần</p>
          <p className="text-2xl font-medium num mt-1">
            {weeklySummary.avg !== null ? `${weeklySummary.avg}%` : '—'}
          </p>
        </div>
      </div>

      <Tabs defaultValue="take">
        <TabsList>
          <TabsTrigger value="take">Tạo &amp; Làm Quiz</TabsTrigger>
          <TabsTrigger value="history">Lịch sử điểm &amp; Từ trả lời sai ({attempts.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="take" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Cấu hình bài kiểm tra</CardTitle>
              <CardDescription>Chọn dạng bài, bộ từ vựng và phạm vi tổng kết</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 items-end">
              <div className="space-y-1.5">
                <Label htmlFor="quiz-mode">Dạng câu hỏi</Label>
                <SelectNative
                  id="quiz-mode"
                  value={quizType}
                  onChange={(e) => setQuizType(e.target.value as QuizType)}
                >
                  {QUIZ_MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </SelectNative>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="quiz-col">Bộ từ vựng</Label>
                <SelectNative
                  id="quiz-col"
                  value={collectionId}
                  onChange={(e) => setCollectionId(e.target.value)}
                >
                  <option value="">Toàn bộ từ của tôi</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.word_count})
                    </option>
                  ))}
                </SelectNative>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="quiz-count">Số câu</Label>
                  <Input
                    id="quiz-count"
                    type="number"
                    min={3}
                    max={40}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value) || 10)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="quiz-scope">Phạm vi</Label>
                  <SelectNative
                    id="quiz-scope"
                    value={periodScope}
                    onChange={(e) => setPeriodScope(e.target.value as 'custom' | 'daily' | 'weekly')}
                  >
                    <option value="custom">Luyện tập</option>
                    <option value="daily">Cuối ngày</option>
                    <option value="weekly">Cuối tuần</option>
                  </SelectNative>
                </div>
              </div>

              <Button variant="accent" onClick={() => void handleStartQuiz()} disabled={generating}>
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                Bắt đầu bài thi
              </Button>
            </CardContent>
          </Card>

          {/* Active Questions */}
          {activeQuiz && questions.length > 0 && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>{activeQuiz.title}</CardTitle>
                    <CardDescription className="num">
                      {questions.length} câu hỏi · Chấm điểm tự động trên Supabase
                    </CardDescription>
                  </div>
                  {gradedResult && (
                    <Badge variant={gradedResult.score >= 70 ? 'positive' : 'negative'}>
                      {gradedResult.correct_count}/{gradedResult.total_questions} đúng ({gradedResult.score}%)
                    </Badge>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                {questions.map((q, idx) => {
                  const resItem = gradedResult?.results.find((r) => r.question_id === q.id);
                  return (
                    <div
                      key={q.id}
                      className="rounded-md border border-[var(--border)] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--muted)] num">
                          Câu {idx + 1} · {q.question_type}
                        </span>
                        {q.audio_text && (
                          <SpeakButton text={q.audio_text} label="Nghe câu hỏi" />
                        )}
                      </div>

                      <p className="text-sm font-medium whitespace-pre-line">{q.prompt}</p>

                      {Array.isArray(q.options) && q.options.length > 0 ? (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {q.options.map((opt) => {
                            const selected = answers[q.id] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                disabled={Boolean(gradedResult)}
                                onClick={() =>
                                  setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                                }
                                className={`text-left rounded-md border px-3 py-2 text-sm transition-colors cursor-pointer ${
                                  selected
                                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50 font-medium'
                                    : 'border-[var(--border)] hover:bg-[var(--raised)]'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <Input
                          disabled={Boolean(gradedResult)}
                          value={answers[q.id] ?? ''}
                          onChange={(e) =>
                            setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder="Nhập đáp án của bạn..."
                        />
                      )}

                      {resItem && (
                        <div className="rounded-md bg-[var(--raised)] p-3 text-xs space-y-1">
                          <div className="flex items-center gap-1.5 font-semibold">
                            {resItem.is_correct ? (
                              <>
                                <CheckCircle2 className="h-4 w-4 text-[var(--positive)]" />
                                <span className="text-[var(--positive)]">Chính xác</span>
                              </>
                            ) : (
                              <>
                                <XCircle className="h-4 w-4 text-[var(--negative)]" />
                                <span className="text-[var(--negative)]">
                                  Sai · Đáp án đúng: {resItem.correct_answer}
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-[var(--muted)]">{resItem.explanation}</p>
                        </div>
                      )}
                    </div>
                  );
                })}

                {!gradedResult && (
                  <div className="flex justify-end">
                    <Button
                      variant="accent"
                      onClick={() => void handleSubmitQuiz()}
                      disabled={submitting}
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      Nộp bài &amp; Chấm điểm
                    </Button>
                  </div>
                )}

                {gradedResult && gradedResult.wrong_vocabulary_ids.length > 0 && (
                  <div className="rounded-md border border-[var(--border)] p-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm">
                      Đã tự động đưa{' '}
                      <span className="num font-semibold">
                        {gradedResult.wrong_vocabulary_ids.length}
                      </span>{' '}
                      từ làm sai vào hàng đợi Smart Review.
                    </p>
                    <Link to="/reviews">
                      <Button variant="outline" size="sm">
                        Ôn lại các từ yếu ngay
                      </Button>
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Lịch sử làm bài kiểm tra</CardTitle>
            </CardHeader>
            <CardContent>
              {attempts.length === 0 ? (
                <p className="py-6 text-center text-sm text-[var(--muted)]">
                  Chưa có lượt thi nào được ghi nhận.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ngày giờ</TableHead>
                      <TableHead>Tên bài kiểm tra</TableHead>
                      <TableHead>Phạm vi</TableHead>
                      <TableHead className="text-right">Đúng</TableHead>
                      <TableHead className="text-right">Từ sai</TableHead>
                      <TableHead className="text-right">Điểm</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attempts.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="text-xs text-[var(--muted)]">
                          {formatDateTimeVi(a.completed_at)}
                        </TableCell>
                        <TableCell className="font-medium">
                          {a.quizzes?.title ?? 'Bài kiểm tra TOEIC'}
                        </TableCell>
                        <TableCell className="text-xs">
                          <Badge variant="neutral">{a.quizzes?.period_scope ?? 'custom'}</Badge>
                        </TableCell>
                        <TableCell className="text-right num">
                          {a.correct_count}/{a.total_questions}
                        </TableCell>
                        <TableCell className="text-right num text-[var(--negative)]">
                          {a.wrong_vocabulary_ids?.length ?? 0}
                        </TableCell>
                        <TableCell className="text-right num font-semibold">{a.score}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
