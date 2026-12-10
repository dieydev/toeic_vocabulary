import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/features/auth/useAuth';
import { Skeleton } from '@/components/ui/progress';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';

export function ProtectedRoute({ requireAdmin = false }: { requireAdmin?: boolean }) {
  const { user, profile, loading, isConfigured } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-svh bg-[var(--ground)] p-8">
        <div className="mx-auto max-w-4xl space-y-4">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  if (!isConfigured) {
    return (
      <div className="min-h-svh flex items-center justify-center bg-[var(--ground)] p-6">
        <div className="max-w-lg w-full space-y-4 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6">
          <Alert variant="warning" title="Chưa cấu hình kết nối Supabase">
            Ứng dụng yêu cầu cấu hình <code>VITE_SUPABASE_URL</code> và{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> trong tệp <code>.env.local</code> để đăng nhập và lưu
            trữ dữ liệu thật. Xem hướng dẫn trong <code>SUPABASE_SETUP.md</code>.
          </Alert>
          <div className="flex gap-2">
            <Link to="/">
              <Button variant="outline">Về trang chủ</Button>
            </Link>
            <Link to="/login">
              <Button variant="accent">Trang đăng nhập</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (profile && !profile.onboarding_completed && location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }

  if (requireAdmin && profile?.role !== 'admin') {
    return (
      <div className="min-h-svh flex items-center justify-center bg-[var(--ground)] p-6">
        <div className="max-w-md w-full rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
          <Alert variant="error" title="Không có quyền quản trị">
            Tài khoản hiện tại không có vai trò Admin. Vui lòng quay lại khu vực học tập.
          </Alert>
          <Link to="/dashboard">
            <Button variant="default">Quay về Dashboard</Button>
          </Link>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
