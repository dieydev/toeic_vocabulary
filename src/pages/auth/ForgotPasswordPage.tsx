import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { ForgotPasswordSchema, type ForgotPasswordFormValues } from '@/schemas/auth';
import { authService } from '@/services/authService';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert } from '@/components/ui/alert';

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(ForgotPasswordSchema),
  });

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setServerError(null);
    try {
      await authService.sendPasswordReset(values.email);
      setSent(true);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Không thể gửi email đặt lại mật khẩu.');
    }
  };

  return (
    <div className="min-h-svh bg-[var(--ground)] flex flex-col">
      <PublicHeader />
      <main className="flex-1 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-xl">Khôi phục mật khẩu</CardTitle>
            <CardDescription>
              Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu qua Supabase Auth.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {serverError && <Alert variant="error">{serverError}</Alert>}
            {sent && (
              <Alert variant="success" title="Đã gửi yêu cầu khôi phục">
                Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi vào hộp
                thư của bạn.
              </Alert>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="fp-email">Email</Label>
                <Input id="fp-email" type="email" placeholder="hocvien@toeic.vn" {...register('email')} />
                {errors.email && <p className="text-xs text-[var(--negative)]">{errors.email.message}</p>}
              </div>

              <Button type="submit" variant="accent" className="w-full" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Gửi liên kết đặt lại mật khẩu
              </Button>
            </form>

            <p className="text-center text-sm text-[var(--muted)]">
              <Link to="/login" className="font-medium text-[var(--accent)] hover:underline">
                Quay lại trang đăng nhập
              </Link>
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
