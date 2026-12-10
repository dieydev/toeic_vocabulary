import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { adminService } from '@/services/adminService';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatNumber } from '@/lib/utils';

export function AdminDashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => adminService.getOverviewStats(),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Admin Dashboard</h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Tổng quan vận hành hệ thống TOEIC Vocabulary AI từ dữ liệu thật trên Supabase.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)] rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
        <div className="p-5">
          <p className="text-xs text-[var(--muted)]">Tổng người dùng</p>
          <p className="mt-1 text-2xl font-semibold num">
            {isLoading ? '—' : formatNumber(data?.totalUsers ?? 0)}
          </p>
          <p className="text-xs text-[var(--faint)] num">
            Đang hoạt động: {formatNumber(data?.activeUsers ?? 0)}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-[var(--muted)]">Từ vựng hệ thống</p>
          <p className="mt-1 text-2xl font-semibold num">
            {isLoading ? '—' : formatNumber(data?.totalSystemWords ?? 0)}
          </p>
          <p className="text-xs text-[var(--faint)]">Bộ từ chuẩn dùng chung</p>
        </div>

        <div className="p-5">
          <p className="text-xs text-[var(--muted)]">Tổng tác vụ Import</p>
          <p className="mt-1 text-2xl font-semibold num">
            {isLoading ? '—' : formatNumber(data?.totalImportJobs ?? 0)}
          </p>
          <p className="text-xs text-[var(--faint)]">Batch queue jobs</p>
        </div>

        <div className="p-5">
          <p className="text-xs text-[var(--muted)]">Chi phí AI ước tính</p>
          <p className="mt-1 text-2xl font-semibold num">
            ${isLoading ? '—' : (data?.totalAiCostUsd ?? 0).toFixed(4)}
          </p>
          <p className="text-xs text-[var(--faint)] num">
            Tokens: {formatNumber(data?.totalAiTokens ?? 0)}
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Quản lý kho từ hệ thống</CardTitle>
            <CardDescription>Thêm hoặc rà soát từ vựng chuẩn TOEIC chia sẻ cho học viên</CardDescription>
          </CardHeader>
          <CardContent>
            <Link to="/admin/vocabulary">
              <Button variant="outline" size="sm">Mở quản lý từ vựng</Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Quản lý người dùng</CardTitle>
            <CardDescription>Xem vai trò, mục tiêu điểm và khóa/mở quyền truy cập</CardDescription>
          </CardHeader>
          <CardContent>
            <Link to="/admin/users">
              <Button variant="outline" size="sm">Mở quản lý người dùng</Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Giám sát AI Usage</CardTitle>
            <CardDescription>Theo dõi log OpenAI, Azure TTS, Azure Pronunciation và lỗi API</CardDescription>
          </CardHeader>
          <CardContent>
            <Link to="/admin/ai-usage">
              <Button variant="outline" size="sm">Mở AI Usage Monitor</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
