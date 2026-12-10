import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, BookOpen, FileUp, RefreshCw } from 'lucide-react';
import { useAuth } from '@/features/auth/useAuth';
import { analyticsService } from '@/services/analyticsService';
import { learningService } from '@/services/learningService';
import { importService } from '@/services/importService';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress, Skeleton } from '@/components/ui/progress';
import { Alert } from '@/components/ui/alert';
import { formatNumber, IMPORT_STATUS_LABELS } from '@/lib/utils';

export function DashboardPage() {
  const { user, profile } = useAuth();

  const {
    data: metrics,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['dashboard-metrics', user?.id, 14],
    queryFn: () => analyticsService.getDashboardMetrics(14),
    enabled: Boolean(user?.id),
  });

  const { data: activePlan } = useQuery({
    queryKey: ['active-study-plan', user?.id],
    queryFn: () => learningService.getActiveStudyPlan(),
    enabled: Boolean(user?.id),
  });

  const { data: importJobs = [] } = useQuery({
    queryKey: ['import-jobs', user?.id],
    queryFn: () => importService.listImportJobs(),
    enabled: Boolean(user?.id),
  });

  const chartData = (metrics?.daily_series ?? []).map((item) => ({
    ...item,
    shortDate: item.date.slice(5),
  }));

  const latestJob = importJobs[0];

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tổng quan học tập</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Mục tiêu {profile?.target_toeic_score ?? 750} điểm · Chỉ tiêu{' '}
            <span className="num font-medium text-[var(--text)]">
              {metrics?.daily_goal ?? 20} từ/ngày
            </span>
            {metrics && metrics.estimated_days_remaining > 0
              ? ` · Dự kiến hoàn thành sau ${metrics.estimated_days_remaining} ngày`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/upload">
            <Button variant="outline">
              <FileUp className="h-4 w-4" />
              Upload 1.250 từ
            </Button>
          </Link>
          <Link to="/learn">
            <Button variant="accent">
              <BookOpen className="h-4 w-4" />
              Học hôm nay
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <Alert variant="error" title="Không thể tải số liệu từ Supabase">
          <div className="flex items-center justify-between gap-3">
            <span>{error instanceof Error ? error.message : 'Lỗi tải dữ liệu.'}</span>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Divided KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)] rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[var(--muted)]">Tổng số từ vựng</p>
          {isLoading ? (
            <Skeleton className="mt-2 h-8 w-20" />
          ) : (
            <p className="mt-1.5 text-2xl sm:text-3xl font-medium num">
              {formatNumber(metrics?.total_words ?? 0)}
            </p>
          )}
          <p className="mt-1 text-xs text-[var(--faint)] num">
            Đã thuộc {formatNumber(metrics?.mastered_words ?? 0)} từ
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs text-[var(--muted)]">Từ đã học</p>
          {isLoading ? (
            <Skeleton className="mt-2 h-8 w-20" />
          ) : (
            <p className="mt-1.5 text-2xl sm:text-3xl font-medium num">
              {formatNumber(metrics?.learned_words ?? 0)}
            </p>
          )}
          <p className="mt-1 text-xs text-[var(--faint)] num">
            Cần ôn hôm nay: {formatNumber(metrics?.due_reviews ?? 0)}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs text-[var(--muted)]">Chuỗi ngày học (Streak)</p>
          {isLoading ? (
            <Skeleton className="mt-2 h-8 w-20" />
          ) : (
            <p className="mt-1.5 text-2xl sm:text-3xl font-medium num">
              {formatNumber(metrics?.streak ?? 0)}{' '}
              <span className="text-sm font-normal text-[var(--muted)]">ngày</span>
            </p>
          )}
          <p className="mt-1 text-xs text-[var(--faint)] num">
            Tổng {formatNumber(metrics?.study_days ?? 0)} ngày hoạt động
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs text-[var(--muted)]">Điểm Quiz &amp; Phát âm</p>
          {isLoading ? (
            <Skeleton className="mt-2 h-8 w-24" />
          ) : (
            <p className="mt-1.5 text-2xl sm:text-3xl font-medium num">
              {metrics?.avg_quiz_score !== null && metrics?.avg_quiz_score !== undefined
                ? `${metrics.avg_quiz_score}`
                : '—'}
              <span className="text-sm font-normal text-[var(--muted)]"> / 100</span>
            </p>
          )}
          <p className="mt-1 text-xs text-[var(--faint)] num">
            Phát âm TB:{' '}
            {metrics?.avg_pronunciation_score !== null && metrics?.avg_pronunciation_score !== undefined
              ? `${metrics.avg_pronunciation_score}/100`
              : 'Chưa có bài chấm'}
          </p>
        </div>
      </div>

      {/* Main chart + Right summary */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Tiến độ 14 ngày gần nhất</CardTitle>
              <CardDescription>Số từ học mới và ôn tập theo từng ngày thực tế</CardDescription>
            </div>
            <Link to="/analytics" className="text-xs font-medium text-[var(--accent)] hover:underline">
              Xem 30 ngày
            </Link>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              {chartData.length === 0 ? (
                <div className="flex h-full items-center justify-center rounded-md border border-dashed border-[var(--control)] text-sm text-[var(--muted)]">
                  Chưa có dữ liệu phiên học. Hãy bắt đầu bài học đầu tiên hoặc tải lên bộ từ vựng.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="var(--rule)" vertical={false} />
                    <XAxis dataKey="shortDate" tick={{ fontSize: 12, fill: 'var(--muted)' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: 'var(--muted)' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="linear"
                      dataKey="words_learned"
                      name="Từ mới"
                      stroke="var(--chart-1)"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="linear"
                      dataKey="words_reviewed"
                      name="Từ đã ôn"
                      stroke="var(--chart-2)"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="lg:col-span-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Hành động ưu tiên</CardTitle>
              <CardDescription>Theo lịch trình FSRS và lộ trình hiện tại</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Link
                to="/reviews"
                className="flex items-center justify-between rounded-md border border-[var(--border)] p-3 hover:bg-[var(--raised)] transition-colors"
              >
                <div>
                  <p className="text-sm font-medium">Ôn tập thông minh FSRS</p>
                  <p className="text-xs text-[var(--muted)] num">
                    {formatNumber(metrics?.due_reviews ?? 0)} từ đang đến hạn ôn
                  </p>
                </div>
                <RefreshCw className="h-4 w-4 text-[var(--accent)]" />
              </Link>

              <Link
                to="/pronunciation"
                className="flex items-center justify-between rounded-md border border-[var(--border)] p-3 hover:bg-[var(--raised)] transition-colors"
              >
                <div>
                  <p className="text-sm font-medium">Luyện phát âm Azure AI</p>
                  <p className="text-xs text-[var(--muted)]">Thu âm WAV &amp; chấm điểm âm vị</p>
                </div>
                <ArrowRight className="h-4 w-4 text-[var(--muted)]" />
              </Link>

              {activePlan && (
                <div className="rounded-md bg-[var(--raised)] p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium truncate">{activePlan.title}</span>
                    <span className="num text-[var(--muted)]">{activePlan.daily_new_words} từ/ngày</span>
                  </div>
                  <Progress
                    value={
                      activePlan.total_words > 0
                        ? ((metrics?.learned_words ?? 0) / activePlan.total_words) * 100
                        : 0
                    }
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {latestJob && (
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">Tác vụ Import gần nhất</CardTitle>
                  <Badge variant={latestJob.status === 'completed' ? 'positive' : 'warning'}>
                    {IMPORT_STATUS_LABELS[latestJob.status]}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between text-[var(--muted)]">
                  <span>Tiến độ xử lý</span>
                  <span className="num font-medium text-[var(--text)]">
                    {latestJob.processed_items} / {latestJob.total_items} từ
                  </span>
                </div>
                <Progress
                  value={
                    latestJob.total_items > 0
                      ? (latestJob.processed_items / latestJob.total_items) * 100
                      : 0
                  }
                />
                <Link to="/upload" className="inline-block text-[var(--accent)] hover:underline pt-1">
                  Quản lý &amp; thử lại tác vụ
                </Link>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Topic Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Chủ đề mạnh và yếu</CardTitle>
          <CardDescription>Xếp hạng từ các chủ đề cần củng cố trước dựa trên độ chính xác</CardDescription>
        </CardHeader>
        <CardContent>
          {!metrics?.topic_breakdown?.length ? (
            <p className="text-sm text-[var(--muted)] py-4 text-center">
              Chưa có dữ liệu chủ đề. Hãy tải lên bộ từ vựng hoặc bắt đầu học để xem thống kê theo
              chủ đề TOEIC.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {metrics.topic_breakdown.map((topic) => (
                <div key={topic.topic} className="rounded-md border border-[var(--border)] p-3 space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium truncate">{topic.topic}</span>
                    <span className="num text-xs text-[var(--muted)]">{topic.accuracy}%</span>
                  </div>
                  <Progress value={topic.accuracy} />
                  <p className="text-xs text-[var(--faint)] num">
                    Đã thuộc {topic.mastered_words}/{topic.total_words} từ
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
