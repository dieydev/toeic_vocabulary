import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '@/features/auth/useAuth';
import { analyticsService } from '@/services/analyticsService';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function LearningCalendarPage() {
  const { user, profile } = useAuth();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const startDate = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const endDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  const { data: sessions = [] } = useQuery({
    queryKey: ['study-sessions', user?.id, startDate, endDate],
    queryFn: () => analyticsService.getStudySessions(startDate, endDate),
    enabled: Boolean(user?.id),
  });

  const sessionMap = useMemo(
    () => new Map(sessions.map((s) => [s.study_date, s])),
    [sessions],
  );

  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7; // Monday = 0
  const cells = Array.from({ length: firstWeekday + lastDay }, (_, i) => {
    if (i < firstWeekday) return null;
    const day = i - firstWeekday + 1;
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return { day, iso, session: sessionMap.get(iso) ?? null };
  });

  const monthLabel = new Intl.DateTimeFormat('vi-VN', { month: 'long', year: 'numeric' }).format(
    cursor,
  );

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Lịch học &amp; Duy trì thói quen</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Theo dõi ngày đạt mục tiêu và ngày thi dự kiến
            {profile?.exam_date ? ` (${profile.exam_date})` : ''}.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            aria-label="Tháng trước"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-40 text-center text-sm font-semibold capitalize">
            {monthLabel}
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            aria-label="Tháng sau"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Nhật ký học tập theo ngày</CardTitle>
          <CardDescription>
            Màu xanh đậm biểu thị ngày đã đạt mục tiêu số từ mới trong ngày
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-medium text-[var(--muted)] mb-2">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {cells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-20 rounded-md bg-transparent" />;
              }

              const totalWords =
                (cell.session?.words_learned ?? 0) + (cell.session?.words_reviewed ?? 0);
              const isExamDay = profile?.exam_date === cell.iso;

              return (
                <div
                  key={cell.iso}
                  className={cn(
                    'h-20 rounded-md border p-2 flex flex-col justify-between text-xs',
                    cell.session?.goal_completed
                      ? 'border-[var(--positive)]/40 bg-[var(--pill-positive-bg)]/50'
                      : totalWords > 0
                      ? 'border-[var(--accent)]/30 bg-[var(--accent-soft)]/30'
                      : 'border-[var(--border)] bg-[var(--surface)]',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="num font-semibold">{cell.day}</span>
                    {isExamDay && <Badge variant="warning">Ngày thi</Badge>}
                  </div>
                  {cell.session ? (
                    <div className="text-[11px] text-[var(--muted)] num space-y-0.5">
                      <p>+{cell.session.words_learned} mới</p>
                      <p>{cell.session.words_reviewed} ôn</p>
                    </div>
                  ) : (
                    <span className="text-[11px] text-[var(--faint)]">—</span>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
