import React from 'react';
import { Button } from '@/components/ui/button';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message || 'Đã xảy ra lỗi giao diện không mong muốn.' };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-svh flex items-center justify-center bg-[var(--ground)] p-6">
          <div className="max-w-md w-full rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
            <AlertTriangle className="mx-auto mb-3 h-9 w-9 text-[var(--negative)]" />
            <h1 className="text-lg font-semibold mb-1">Đã xảy ra sự cố hiển thị</h1>
            <p className="text-sm text-[var(--muted)] mb-4">{this.state.errorMessage}</p>
            <Button
              variant="accent"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.href = '/';
              }}
            >
              <RotateCcw className="h-4 w-4" />
              Tải lại ứng dụng
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
