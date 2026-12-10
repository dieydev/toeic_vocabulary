import { Link } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { useAppStore } from '@/stores/appStore';
import { useAuth } from '@/features/auth/useAuth';

export function BrandMark() {
  return (
    <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-ink)] shrink-0">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
        <path d="M4 6h10M9 6v12M15 11l3 7 3-7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function PublicHeader() {
  const { user } = useAuth();
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  return (
    <header className="border-b border-[var(--border)] bg-[var(--ground)]">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 font-semibold text-[var(--text)]">
          <BrandMark />
          <span>TOEIC Vocabulary AI</span>
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm text-[var(--muted)]">
          <a href="#quy-trinh" className="hover:text-[var(--text)] transition-colors">
            Quy trình 1.250 từ
          </a>
          <a href="#tinh-nang" className="hover:text-[var(--text)] transition-colors">
            Phát âm &amp; FSRS
          </a>
          <a href="#cau-hoi" className="hover:text-[var(--text)] transition-colors">
            Câu hỏi thường gặp
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label="Chuyển giao diện Sáng / Tối"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          {user ? (
            <Link to="/dashboard" className={buttonVariants({ variant: 'accent', size: 'sm' })}>
              Vào không gian học
            </Link>
          ) : (
            <>
              <Link to="/login" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
                Đăng nhập
              </Link>
              <Link to="/register" className={buttonVariants({ variant: 'default', size: 'sm' })}>
                Tạo tài khoản
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
