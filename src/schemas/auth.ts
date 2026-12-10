import { z } from 'zod';

export const LoginSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự'),
});

export const RegisterSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Vui lòng nhập họ tên tối thiểu 2 ký tự'),
    email: z.string().email('Email không hợp lệ'),
    password: z
      .string()
      .min(8, 'Mật khẩu tối thiểu 8 ký tự')
      .regex(/[A-Za-z]/, 'Mật khẩu cần ít nhất 1 chữ cái')
      .regex(/[0-9]/, 'Mật khẩu cần ít nhất 1 chữ số'),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Mật khẩu xác nhận không khớp',
  });

export const ForgotPasswordSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
});

export const OnboardingSchema = z.object({
  fullName: z.string().trim().min(2, 'Vui lòng nhập tên hiển thị'),
  currentLevel: z.enum(['beginner', 'intermediate', 'upper_intermediate', 'advanced']),
  targetToeicScore: z.coerce.number().int().min(300, 'Tối thiểu 300').max(990, 'Tối đa 990'),
  dailyNewWordsGoal: z.coerce.number().int().min(5, 'Tối thiểu 5 từ/ngày').max(150, 'Tối đa 150 từ/ngày'),
  examDate: z.string().optional(),
  preferredAccent: z.enum(['en-US', 'en-GB']),
});

export const ProfileSettingsSchema = z.object({
  fullName: z.string().trim().min(2, 'Tên tối thiểu 2 ký tự'),
  currentLevel: z.enum(['beginner', 'intermediate', 'upper_intermediate', 'advanced']),
  targetToeicScore: z.coerce.number().int().min(300).max(990),
  examDate: z.string().optional(),
  dailyNewWordsGoal: z.coerce.number().int().min(5).max(150),
  dailyReviewLimit: z.coerce.number().int().min(10).max(500),
  preferredAccent: z.enum(['en-US', 'en-GB']),
  ttsSpeed: z.coerce.number().min(0.6).max(1.5),
  autoPlayAudio: z.boolean(),
  studyReminderEnabled: z.boolean(),
  studyReminderTime: z.string().regex(/^\d{2}:\d{2}/, 'Giờ nhắc không hợp lệ'),
  fsrsDesiredRetention: z.coerce.number().min(0.75).max(0.97),
});

export type LoginFormValues = z.infer<typeof LoginSchema>;
export type RegisterFormValues = z.infer<typeof RegisterSchema>;
export type ForgotPasswordFormValues = z.infer<typeof ForgotPasswordSchema>;
export type OnboardingFormValues = z.infer<typeof OnboardingSchema>;
export type ProfileSettingsFormValues = z.infer<typeof ProfileSettingsSchema>;
