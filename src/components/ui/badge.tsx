import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
  {
    variants: {
      variant: {
        neutral: 'bg-[var(--pill-neutral-bg)] text-[var(--pill-neutral-ink)]',
        positive: 'bg-[var(--pill-positive-bg)] text-[var(--pill-positive-ink)]',
        negative: 'bg-[var(--pill-negative-bg)] text-[var(--pill-negative-ink)]',
        warning: 'bg-[var(--pill-warning-bg)] text-[var(--pill-warning-ink)]',
        accent: 'bg-[var(--accent-soft)] text-[var(--accent)]',
        outline: 'border border-[var(--border)] bg-transparent text-[var(--muted)]',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
