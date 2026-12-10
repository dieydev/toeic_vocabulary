import { useQuery } from '@tanstack/react-query';
import { adminService } from '@/services/adminService';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTimeVi, formatNumber } from '@/lib/utils';

export function AiUsageMonitoringPage() {
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['admin-ai-usage'],
    queryFn: () => adminService.listAiUsageLogs(120),
  });

  const totalCost = logs.reduce((acc, l) => acc + Number(l.estimated_cost_usd ?? 0), 0);
  const totalTokens = logs.reduce((acc, l) => acc + Number(l.total_tokens ?? 0), 0);
  const errorCount = logs.filter((l) => l.status === 'error' || l.status === 'unconfigured').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Giám sát AI Usage &amp; Chi phí</h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Theo dõi lượt gọi OpenAI, Azure TTS, Azure Pronunciation Assessment, độ trễ và chi phí
          ước tính theo thời gian thực.
        </p>
      </div>

      <div className="grid grid-cols-3 divide-x divide-[var(--border)] rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">Tổng lượt gọi (120 gần nhất)</p>
          <p className="mt-1 text-2xl font-semibold num">{formatNumber(logs.length)}</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">Tổng Token / Chi phí USD</p>
          <p className="mt-1 text-2xl font-semibold num">
            {formatNumber(totalTokens)}{' '}
            <span className="text-sm font-normal text-[var(--muted)]">
              (${totalCost.toFixed(4)})
            </span>
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[var(--muted)]">Lỗi / Chưa cấu hình</p>
          <p className="mt-1 text-2xl font-semibold num text-[var(--negative)]">
            {formatNumber(errorCount)}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Nhật ký chi tiết Edge Functions</CardTitle>
          <CardDescription>Dữ liệu đọc trực tiếp từ bảng <code>ai_usage_logs</code></CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-6 text-center text-sm text-[var(--muted)]">Đang tải nhật ký AI...</p>
          ) : logs.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--muted)]">
              Chưa có lượt gọi AI nào được ghi nhận.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Thời gian</TableHead>
                  <TableHead>Chức năng</TableHead>
                  <TableHead>Nhà cung cấp</TableHead>
                  <TableHead>Model / Voice</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-right">Tokens</TableHead>
                  <TableHead className="text-right">Độ trễ</TableHead>
                  <TableHead className="text-right">Chi phí ($)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs text-[var(--muted)]">
                      {formatDateTimeVi(log.created_at)}
                    </TableCell>
                    <TableCell className="font-medium text-xs">{log.feature}</TableCell>
                    <TableCell className="text-xs">{log.provider}</TableCell>
                    <TableCell className="text-xs text-[var(--muted)]">{log.model_or_voice || '—'}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          log.status === 'success'
                            ? 'positive'
                            : log.status === 'rate_limited'
                            ? 'warning'
                            : 'negative'
                        }
                      >
                        {log.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right num text-xs">{formatNumber(log.total_tokens)}</TableCell>
                    <TableCell className="text-right num text-xs">{log.latency_ms} ms</TableCell>
                    <TableCell className="text-right num text-xs">
                      {Number(log.estimated_cost_usd).toFixed(5)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
