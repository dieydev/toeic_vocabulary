import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { ProfileSettingsSchema, type ProfileSettingsFormValues } from '@/schemas/auth';
import { useAuth } from '@/features/auth/useAuth';
import { authService } from '@/services/authService';
import { useAppStore } from '@/stores/appStore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectNative } from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import type { ThemePreference } from '@/types/database';

export function ProfileSettingsPage() {
  const { user, profile, settings, refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [purging, setPurging] = useState(false);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const setPreferredAccent = useAppStore((s) => s.setPreferredAccent);
  const setSpeechRate = useAppStore((s) => s.setSpeechRate);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileSettingsFormValues>({
    resolver: zodResolver(ProfileSettingsSchema) as never,
    defaultValues: {
      fullName: profile?.full_name || '',
      currentLevel: profile?.current_level || 'intermediate',
      targetToeicScore: profile?.target_toeic_score || 750,
      examDate: profile?.exam_date || '',
      dailyNewWordsGoal: settings?.daily_new_words_goal || 20,
      dailyReviewLimit: settings?.daily_review_limit || 80,
      preferredAccent: settings?.preferred_accent || 'en-US',
      ttsSpeed: Number(settings?.tts_speed ?? 1.0),
      autoPlayAudio: settings?.auto_play_audio ?? true,
      studyReminderEnabled: settings?.study_reminder_enabled ?? true,
      studyReminderTime: settings?.study_reminder_time?.slice(0, 5) || '20:00',
      fsrsDesiredRetention: Number(settings?.fsrs_desired_retention ?? 0.9),
    },
  });

  useEffect(() => {
    if (profile && settings) {
      reset({
        fullName: profile.full_name,
        currentLevel: profile.current_level,
        targetToeicScore: profile.target_toeic_score,
        examDate: profile.exam_date || '',
        dailyNewWordsGoal: settings.daily_new_words_goal,
        dailyReviewLimit: settings.daily_review_limit,
        preferredAccent: settings.preferred_accent,
        ttsSpeed: Number(settings.tts_speed ?? 1.0),
        autoPlayAudio: settings.auto_play_audio,
        studyReminderEnabled: settings.study_reminder_enabled,
        studyReminderTime: settings.study_reminder_time?.slice(0, 5) || '20:00',
        fsrsDesiredRetention: Number(settings.fsrs_desired_retention ?? 0.9),
      });
    }
  }, [profile, reset, settings]);

  const onSubmit = async (values: ProfileSettingsFormValues) => {
    if (!user?.id) return;
    try {
      await authService.updateProfileAndSettings(user.id, values);
      setPreferredAccent(values.preferredAccent);
      setSpeechRate(values.ttsSpeed);
      await refreshProfile();
      toast.success('Đã lưu cài đặt hồ sơ và lộ trình học.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu cài đặt.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Cài đặt hồ sơ &amp; Lộ trình</h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Mọi thay đổi được đồng bộ trên Supabase để dùng chung khi bạn đăng nhập trên thiết bị khác.
        </p>
      </div>

      {/* Theme section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Giao diện hiển thị</CardTitle>
          <CardDescription>Chuyển đổi giữa Light Mode, Dark Mode hoặc theo hệ điều hành</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {[
            { value: 'light', label: 'Giao diện Sáng' },
            { value: 'dark', label: 'Giao diện Tối' },
            { value: 'system', label: 'Theo hệ thống' },
          ].map((opt) => (
            <Button
              key={opt.value}
              variant={theme === opt.value ? 'accent' : 'outline'}
              size="sm"
              onClick={() => setTheme(opt.value as ThemePreference)}
            >
              {opt.label}
            </Button>
          ))}
        </CardContent>
      </Card>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Thông tin học viên &amp; Mục tiêu TOEIC</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="set-name">Họ và tên</Label>
              <Input id="set-name" {...register('fullName')} />
              {errors.fullName && <p className="text-xs text-[var(--negative)]">{errors.fullName.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-level">Trình độ hiện tại</Label>
              <SelectNative id="set-level" {...register('currentLevel')}>
                <option value="beginner">Cơ bản (300–450)</option>
                <option value="intermediate">Trung cấp (450–650)</option>
                <option value="upper_intermediate">Khá (650–800)</option>
                <option value="advanced">Nâng cao (800–990)</option>
              </SelectNative>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-target">Mục tiêu điểm TOEIC</Label>
              <Input id="set-target" type="number" min={300} max={990} {...register('targetToeicScore')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-exam">Ngày thi dự kiến</Label>
              <Input id="set-exam" type="date" {...register('examDate')} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Chỉ tiêu học, Phát âm &amp; Thuật toán FSRS</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="set-daily">Số từ mới mỗi ngày</Label>
              <Input id="set-daily" type="number" min={5} max={150} {...register('dailyNewWordsGoal')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-review-limit">Giới hạn ôn tập / ngày</Label>
              <Input id="set-review-limit" type="number" min={10} max={500} {...register('dailyReviewLimit')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-accent">Giọng Azure TTS mặc định</Label>
              <SelectNative id="set-accent" {...register('preferredAccent')}>
                <option value="en-US">Anh - Mỹ (en-US)</option>
                <option value="en-GB">Anh - Anh (en-GB)</option>
              </SelectNative>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-speed">Tốc độ đọc TTS (0.6 – 1.5)</Label>
              <Input id="set-speed" type="number" step="0.05" min={0.6} max={1.5} {...register('ttsSpeed')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-retention">Tỷ lệ ghi nhớ FSRS mục tiêu (0.75 – 0.97)</Label>
              <Input
                id="set-retention"
                type="number"
                step="0.01"
                min={0.75}
                max={0.97}
                {...register('fsrsDesiredRetention')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-reminder-time">Giờ nhắc học hằng ngày</Label>
              <Input id="set-reminder-time" type="time" {...register('studyReminderTime')} />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <input id="set-autoplay" type="checkbox" {...register('autoPlayAudio')} />
              <Label htmlFor="set-autoplay">Tự động phát âm khi mở từ mới</Label>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <input id="set-reminder" type="checkbox" {...register('studyReminderEnabled')} />
              <Label htmlFor="set-reminder">Bật nhắc nhở học từ hằng ngày</Label>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" variant="accent" disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Lưu toàn bộ cài đặt
          </Button>
        </div>
      </form>

      {/* Danger Zone: User Data Deletion */}
      <Card className="border-[var(--negative)]/30">
        <CardHeader>
          <CardTitle className="text-base text-[var(--negative)]">Xóa dữ liệu học tập cá nhân</CardTitle>
          <CardDescription>
            Xóa toàn bộ bộ từ cá nhân, file đã upload, bản ghi âm phát âm, tiến độ FSRS và lịch sử
            Quiz của tài khoản này. Thao tác không thể hoàn tác.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Dialog open={purgeOpen} onOpenChange={setPurgeOpen}>
            <DialogTrigger asChild>
              <Button variant="destructive" size="sm">
                <Trash2 className="h-4 w-4" />
                Xóa toàn bộ dữ liệu học tập
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Xác nhận xóa dữ liệu cá nhân</DialogTitle>
                <DialogDescription>
                  Toàn bộ từ vựng cá nhân, file tài liệu, audio ghi âm và lịch sử học trên Supabase
                  sẽ bị xóa vĩnh viễn.
                </DialogDescription>
              </DialogHeader>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setPurgeOpen(false)} disabled={purging}>
                  Hủy
                </Button>
                <Button
                  variant="destructive"
                  disabled={purging}
                  onClick={async () => {
                    if (!user?.id) return;
                    setPurging(true);
                    try {
                      await authService.purgePersonalLearningData(user.id);
                      queryClient.clear();
                      setPurgeOpen(false);
                      toast.success('Đã xóa toàn bộ dữ liệu học tập cá nhân.');
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Không thể xóa dữ liệu.');
                    } finally {
                      setPurging(false);
                    }
                  }}
                >
                  {purging && <Loader2 className="h-4 w-4 animate-spin" />}
                  Xác nhận xóa vĩnh viễn
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>
    </div>
  );
}
