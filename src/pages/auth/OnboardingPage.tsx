import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { OnboardingSchema, type OnboardingFormValues } from '@/schemas/auth';
import { useAuth } from '@/features/auth/useAuth';
import { authService } from '@/services/authService';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectNative } from '@/components/ui/alert';

export function OnboardingPage() {
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingFormValues>({
    resolver: zodResolver(OnboardingSchema) as never,
    defaultValues: {
      fullName: profile?.full_name || '',
      currentLevel: profile?.current_level || 'intermediate',
      targetToeicScore: profile?.target_toeic_score || 750,
      dailyNewWordsGoal: 20,
      examDate: profile?.exam_date || '',
      preferredAccent: 'en-US',
    },
  });

  const onSubmit = async (values: OnboardingFormValues) => {
    if (!user?.id) return;
    try {
      await authService.completeOnboarding(user.id, values);
      await refreshProfile();
      toast.success('Đã thiết lập lộ trình học cá nhân hóa.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu thiết lập ban đầu.');
    }
  };

  return (
    <div className="min-h-svh bg-[var(--ground)] flex items-center justify-center p-4">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle className="text-xl">Thiết lập lộ trình học TOEIC</CardTitle>
          <CardDescription>
            Thông tin này giúp hệ thống tính số từ cần học mỗi ngày và ưu tiên giọng đọc phù hợp.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ob-name">Tên hiển thị</Label>
                <Input id="ob-name" {...register('fullName')} />
                {errors.fullName && (
                  <p className="text-xs text-[var(--negative)]">{errors.fullName.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ob-level">Trình độ hiện tại</Label>
                <SelectNative id="ob-level" {...register('currentLevel')}>
                  <option value="beginner">Cơ bản (dưới 450)</option>
                  <option value="intermediate">Trung cấp (450–650)</option>
                  <option value="upper_intermediate">Khá (650–800)</option>
                  <option value="advanced">Nâng cao (800+)</option>
                </SelectNative>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ob-target">Mục tiêu điểm TOEIC</Label>
                <Input id="ob-target" type="number" min={300} max={990} step={5} {...register('targetToeicScore')} />
                {errors.targetToeicScore && (
                  <p className="text-xs text-[var(--negative)]">{errors.targetToeicScore.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ob-daily">Số từ mới mỗi ngày</Label>
                <Input id="ob-daily" type="number" min={5} max={150} {...register('dailyNewWordsGoal')} />
                {errors.dailyNewWordsGoal && (
                  <p className="text-xs text-[var(--negative)]">{errors.dailyNewWordsGoal.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ob-exam">Ngày thi dự kiến (tùy chọn)</Label>
                <Input id="ob-exam" type="date" {...register('examDate')} />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ob-accent">Giọng phát âm mặc định</Label>
                <SelectNative id="ob-accent" {...register('preferredAccent')}>
                  <option value="en-US">Anh - Mỹ (en-US · AriaNeural)</option>
                  <option value="en-GB">Anh - Anh (en-GB · SoniaNeural)</option>
                </SelectNative>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="submit" variant="accent" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Lưu và bắt đầu học
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
