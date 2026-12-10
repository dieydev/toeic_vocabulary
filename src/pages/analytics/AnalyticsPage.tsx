import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '@/features/auth/useAuth';
import { analyticsService } from '@/services/analyticsService';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { formatNumber } from '@/lib/utils';

export function AnalyticsPage() {
  const { user } = useAuth();
  const [rangeDays, setRangeDays] = useState<7 | 30>(30);

  const { data: metrics, isLoading } = useQuery({
    queryKey: ['analytics-metrics', user?.id, rangeDays],
    queryFn: () => analyticsService.getDashboardMetrics(rangeDays),
    enabled: Boolean(user?.id),
  });

  const series = (metrics?.daily_series ?? []).map((d) => ({
    ...d,
    shortDate: d.date.slice(5),
    totalActivity: d.words_learned + d.words_reviewed,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Thống kê học tập chuyên sâu</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Số liệu tổng hợp trực tiếp từ PostgreSQL dựa trên tiến độ học, bài Quiz và chấm phát âm
            thực tế.
          </p>
        </div>

        <div className="inline-flex rounded-[var(--radius-control)] bg-[var(--raised)] p-1">
          <Button
            size="sm"
            variant={rangeDays === 7 ? 'default' : 'ghost'}
            onClick={() => setRangeDays(7)}
          >
            7 ngày
          </Button>
          <Button
            size="sm"
            variant={rangeDays === 30 ? 'default' : 'ghost'}
            onClick={() => setRangeDays(30)}
          >
            30 ngày
          </Button>
        </div>
      </div>

      {/* KPI summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)] rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
        {[
          { label: 'Tổng từ vựng', value: formatNumber(metrics?.total_words ?? 0) },
          { label: 'Đã học / Thuộc', value: `${metrics?.learned_words ?? 0} / ${metrics?.mastered_words ?? 0}` },
          { label: 'Streak / Ngày học', value: `${metrics?.streak ?? 0} / ${metrics?.study_days ?? 0}` },
          {
            label: 'Điểm Quiz TB',
            value:
              metrics?.avg_quiz_score !== null && metrics?.avg_quiz_score !== undefined
                ? `${metrics.avg_quiz_score}%`
                : '—',
          },
          {
            label: 'Dự báo hoàn thành',
            value:
              metrics?.estimated_days_remaining !== undefined
                ? `${metrics.estimated_days_remaining} ngày`
                : '—',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="p-4">
            <p className="text-xs text-[var(--muted)]">{kpi.label}</p>
            <p className="mt-1 text-xl font-semibold num">{isLoading ? '—' : kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Từ mới &amp; Ôn tập ({rangeDays} ngày)
            </CardTitle>
            <CardDescription>Biểu đồ cột tổng hợp số từ hoàn thành mỗi ngày</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="var(--rule)" vertical={false} />
                <XAxis dataKey="shortDate" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="words_learned" name="Từ mới" fill="var(--chart-1)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="words_reviewed" name="Ôn tập" fill="var(--chart-2)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Thời lượng học &amp; Luyện tập ({rangeDays} ngày)</CardTitle>
            <CardDescription>Số phút học và lượt thực hành phát âm / quiz</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="var(--rule)" vertical={false} />
                <XAxis dataKey="shortDate" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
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
                  dataKey="study_minutes"
                  name="Phút học"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="linear"
                  dataKey="pronunciations_practiced"
                  name="Luyện phát âm"
                  stroke="var(--chart-3)"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Topic Strength / Weakness */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Phân tích chủ đề mạnh &amp; yếu</CardTitle>
          <CardDescription>Xếp hạng từ mức độ thành thạo thấp nhất để ưu tiên ôn tập</CardDescription>
        </CardHeader>
        <CardContent>
          {!metrics?.topic_breakdown?.length ? (
            <p className="py-6 text-center text-sm text-[var(--muted)]">
              Chưa có dữ liệu chủ đề.
            </p>
          ) : (
            <div className="space-y-4">
              {metrics.topic_breakdown.map((t) => (
                <div key={t.topic} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">{t.topic}</span>
                    <span className="num text-xs text-[var(--muted)]">
                      {t.mastered_words}/{t.total_words} đã thuộc · Độ chính xác {t.accuracy}%
                    </span>
                  </div>
                  <Progress value={t.accuracy} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
