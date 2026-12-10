import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { DifficultyLevel, ImportStatus, WordStatus } from '@/types/database';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('vi-VN').format(n);
}

export function formatDateVi(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatDateTimeVi(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDurationMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const WORD_STATUS_LABELS: Record<WordStatus, string> = {
  new: 'Từ mới',
  learning: 'Đang học',
  reviewing: 'Đang ôn tập',
  mastered: 'Đã thuộc',
  difficult: 'Cần ôn kỹ',
};

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  beginner: 'Cơ bản (300–450)',
  intermediate: 'Trung cấp (450–650)',
  upper_intermediate: 'Khá (650–800)',
  advanced: 'Nâng cao (800–990)',
};

export const IMPORT_STATUS_LABELS: Record<ImportStatus, string> = {
  uploading: 'Đang upload',
  extracting: 'Đang trích xuất',
  preview_ready: 'Sẵn sàng xem trước',
  queued: 'Chờ phân tích AI',
  analyzing: 'Đang phân tích',
  verifying: 'Đang kiểm tra',
  completed: 'Hoàn thành',
  partial_failed: 'Hoàn thành một phần',
  failed: 'Thất bại',
  cancelled: 'Đã hủy',
};
