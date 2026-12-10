import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-control)] text-sm font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
  {
    variants: {
      variant: {
        default: 'bg-[var(--primary)] text-[var(--primary-ink)] hover:opacity-90',
        accent: 'bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90',
        secondary: 'bg-[var(--raised)] text-[var(--text)] hover:bg-[var(--active)]',
        outline: 'border border-[var(--control)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--raised)]',
        ghost: 'bg-transparent text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--text)]',
        destructive: 'bg-[var(--negative)] text-white hover:opacity-90',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        default: 'h-9 px-4 text-sm',
        lg: 'h-11 px-5 text-sm',
        icon: 'h-9 w-9 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = 'Button';
