import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <div className="min-h-svh flex items-center justify-center bg-[var(--ground)] p-6">
      <div className="max-w-md w-full rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-4">
        <p className="num text-4xl font-semibold text-[var(--muted)]">404</p>
        <h1 className="text-xl font-semibold">Không tìm thấy trang bạn yêu cầu</h1>
        <p className="text-sm text-[var(--muted)]">
          Đường dẫn không tồn tại hoặc tài nguyên đã bị di chuyển.
        </p>
        <div className="flex justify-center gap-2 pt-2">
          <Link to="/dashboard">
            <Button variant="accent">Về Dashboard</Button>
          </Link>
          <Link to="/">
            <Button variant="outline">Trang chủ</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
