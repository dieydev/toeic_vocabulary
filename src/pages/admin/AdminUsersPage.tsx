import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { adminService } from '@/services/adminService';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateVi } from '@/lib/utils';

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => adminService.listProfiles(),
  });

  const toggleActive = async (userId: string, currentActive: boolean) => {
    try {
      await adminService.updateUserRoleOrStatus(userId, { is_active: !currentActive });
      await queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success('Đã cập nhật trạng thái tài khoản.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể cập nhật tài khoản.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Quản lý người dùng</h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Danh sách học viên và quản trị viên thực tế từ bảng <code>profiles</code>.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tài khoản hệ thống ({profiles.length})</CardTitle>
          <CardDescription>Trigger bảo vệ ngăn người dùng tự nâng quyền Admin</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-6 text-center text-sm text-[var(--muted)]">Đang tải danh sách...</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Họ tên</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Vai trò</TableHead>
                  <TableHead className="text-right">Mục tiêu TOEIC</TableHead>
                  <TableHead>Ngày tạo</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {profiles.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.full_name || '—'}</TableCell>
                    <TableCell className="text-xs text-[var(--muted)]">{p.email}</TableCell>
                    <TableCell>
                      <Badge variant={p.role === 'admin' ? 'accent' : 'neutral'}>{p.role}</Badge>
                    </TableCell>
                    <TableCell className="text-right num">{p.target_toeic_score}</TableCell>
                    <TableCell className="text-xs text-[var(--muted)]">
                      {formatDateVi(p.created_at)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={p.is_active ? 'positive' : 'negative'}>
                        {p.is_active ? 'Hoạt động' : 'Tạm khóa'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void toggleActive(p.id, p.is_active)}
                      >
                        {p.is_active ? 'Khóa' : 'Mở khóa'}
                      </Button>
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
