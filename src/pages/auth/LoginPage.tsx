import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { LoginSchema, type LoginFormValues } from '@/schemas/auth';
import { authService } from '@/services/authService';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert } from '@/components/ui/alert';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);
  const configured = isSupabaseConfigured();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(LoginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await authService.signIn(values.email, values.password);
      toast.success('Đăng nhập thành công.');
      const redirectTo = (location.state as { from?: string } | null)?.from || '/dashboard';
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Đăng nhập thất bại.';
      setServerError(msg);
    }
  };

  return (
    <div className="min-h-svh bg-[var(--ground)] flex flex-col">
      <PublicHeader />
      <main className="flex-1 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-xl">Đăng nhập tài khoản</CardTitle>
            <CardDescription>
              Đồng bộ lộ trình từ vựng, lịch sử phát âm và ôn tập FSRS trên mọi thiết bị.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!configured && (
              <Alert variant="warning" title="Chưa kết nối Supabase">
                Vui lòng cấu hình <code>VITE_SUPABASE_URL</code> và{' '}
                <code>VITE_SUPABASE_ANON_KEY</code> trong <code>.env.local</code>.
              </Alert>
            )}
            {serverError && <Alert variant="error">{serverError}</Alert>}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  type="email"
                  placeholder="hocvien@toeic.vn"
                  autoComplete="email"
                  {...register('email')}
                />
                {errors.email && <p className="text-xs text-[var(--negative)]">{errors.email.message}</p>}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="login-password">Mật khẩu</Label>
                  <Link
                    to="/forgot-password"
                    className="text-xs text-[var(--accent)] hover:underline"
                  >
                    Quên mật khẩu?
                  </Link>
                </div>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  {...register('password')}
                />
                {errors.password && (
                  <p className="text-xs text-[var(--negative)]">{errors.password.message}</p>
                )}
              </div>

              <Button type="submit" variant="accent" className="w-full" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Đăng nhập
              </Button>
            </form>

            <p className="text-center text-sm text-[var(--muted)]">
              Chưa có tài khoản?{' '}
              <Link to="/register" className="font-medium text-[var(--accent)] hover:underline">
                Đăng ký miễn phí
              </Link>
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
