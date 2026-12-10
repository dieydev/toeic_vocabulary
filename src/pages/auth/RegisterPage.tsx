import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { RegisterSchema, type RegisterFormValues } from '@/schemas/auth';
import { authService } from '@/services/authService';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert } from '@/components/ui/alert';

export function RegisterPage() {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmEmailNotice, setConfirmEmailNotice] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(RegisterSchema),
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const res = await authService.signUp(values.email, values.password, values.fullName);
      if (res.session) {
        toast.success('Đăng ký tài khoản thành công.');
        navigate('/onboarding', { replace: true });
      } else {
        setConfirmEmailNotice(true);
        toast.success('Đã gửi email xác nhận tài khoản.');
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Không thể tạo tài khoản.');
    }
  };

  return (
    <div className="min-h-svh bg-[var(--ground)] flex flex-col">
      <PublicHeader />
      <main className="flex-1 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-xl">Tạo tài khoản học TOEIC</CardTitle>
            <CardDescription>
              Thiết lập mục tiêu điểm TOEIC và lưu trữ bộ 1.250 từ vựng cá nhân hóa.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {serverError && <Alert variant="error">{serverError}</Alert>}
            {confirmEmailNotice && (
              <Alert variant="success" title="Kiểm tra hộp thư của bạn">
                Chúng tôi đã gửi liên kết xác thực tới email bạn đăng ký. Hãy xác nhận để bắt đầu
                học.
              </Alert>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="reg-name">Họ và tên</Label>
                <Input id="reg-name" placeholder="Nguyễn Minh Anh" {...register('fullName')} />
                {errors.fullName && (
                  <p className="text-xs text-[var(--negative)]">{errors.fullName.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-email">Email</Label>
                <Input id="reg-email" type="email" placeholder="minhanh@toeic.vn" {...register('email')} />
                {errors.email && <p className="text-xs text-[var(--negative)]">{errors.email.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-pass">Mật khẩu</Label>
                <Input id="reg-pass" type="password" {...register('password')} />
                {errors.password && (
                  <p className="text-xs text-[var(--negative)]">{errors.password.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-confirm">Xác nhận mật khẩu</Label>
                <Input id="reg-confirm" type="password" {...register('confirmPassword')} />
                {errors.confirmPassword && (
                  <p className="text-xs text-[var(--negative)]">{errors.confirmPassword.message}</p>
                )}
              </div>

              <Button type="submit" variant="accent" className="w-full" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Đăng ký tài khoản
              </Button>
            </form>

            <p className="text-center text-sm text-[var(--muted)]">
              Đã có tài khoản?{' '}
              <Link to="/login" className="font-medium text-[var(--accent)] hover:underline">
                Đăng nhập
              </Link>
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
