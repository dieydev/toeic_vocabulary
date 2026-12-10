import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  CalendarDays,
  CheckCircle2,
  FileUp,
  FolderKanban,
  Headphones,
  Heart,
  HelpCircle,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  Moon,
  RefreshCw,
  Settings,
  Shield,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/features/auth/useAuth';
import { useAppStore } from '@/stores/appStore';
import { analyticsService } from '@/services/analyticsService';
import { BrandMark } from '@/components/layout/PublicHeader';
import { Button } from '@/components/ui/button';
import { cn, formatDateTimeVi } from '@/lib/utils';

interface NavGroup {
  label: string;
  items: Array<{
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const LEARNER_GROUPS: NavGroup[] = [
  {
    label: 'Học tập mỗi ngày',
    items: [
      { to: '/dashboard', label: 'Tổng quan', icon: LayoutDashboard },
      { to: '/learn', label: 'Học từ hằng ngày', icon: BookOpen },
      { to: '/flashcards', label: 'Flashcards', icon: Layers },
      { to: '/reviews', label: 'Ôn tập thông minh', icon: RefreshCw },
      { to: '/quiz', label: 'Trung tâm Quiz', icon: HelpCircle },
    ],
  },
  {
    label: 'Kỹ năng & AI',
    items: [
      { to: '/listening', label: 'Luyện nghe', icon: Headphones },
      { to: '/pronunciation', label: 'Chấm phát âm AI', icon: Mic },
      { to: '/ai-tutor', label: 'Gia sư AI Tutor', icon: Bot },
    ],
  },
  {
    label: 'Tài liệu & Kho từ',
    items: [
      { to: '/upload', label: 'Tải tài liệu 1.250 từ', icon: FileUp },
      { to: '/collections', label: 'Bộ từ vựng', icon: FolderKanban },
      { to: '/favorites', label: 'Từ yêu thích', icon: Heart },
    ],
  },
  {
    label: 'Tiến độ & Tài khoản',
    items: [
      { to: '/analytics', label: 'Thống kê chi tiết', icon: BarChart3 },
      { to: '/calendar', label: 'Lịch học', icon: CalendarDays },
      { to: '/settings', label: 'Cài đặt hồ sơ', icon: Settings },
    ],
  },
];

const ADMIN_GROUP: NavGroup = {
  label: 'Quản trị hệ thống',
  items: [
    { to: '/admin', label: 'Admin Dashboard', icon: Shield },
    { to: '/admin/vocabulary', label: 'Quản lý từ vựng', icon: BookOpen },
    { to: '/admin/users', label: 'Quản lý người dùng', icon: Users },
    { to: '/admin/ai-usage', label: 'Giám sát AI Usage', icon: Activity },
  ],
};

export function AppShell() {
  const { profile, user, signOut } = useAuth();
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const mobileSidebarOpen = useAppStore((s) => s.mobileSidebarOpen);
  const setMobileSidebarOpen = useAppStore((s) => s.setMobileSidebarOpen);
  const [notifOpen, setNotifOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () => analyticsService.listNotifications(),
    enabled: Boolean(user?.id),
  });

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const groups = profile?.role === 'admin' ? [...LEARNER_GROUPS, ADMIN_GROUP] : LEARNER_GROUPS;

  const handleSignOut = async () => {
    await signOut();
    queryClient.clear();
    navigate('/login');
  };

  const handleMarkRead = async (id: string, actionUrl: string | null) => {
    await analyticsService.markNotificationRead(id);
    await queryClient.invalidateQueries({ queryKey: ['notifications', user?.id] });
    setNotifOpen(false);
    if (actionUrl) navigate(actionUrl);
  };

  return (
    <div className="min-h-svh bg-[var(--ground)] text-[var(--text)] lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      {/* Mobile Backdrop */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        aria-label="Điều hướng chính"
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-[var(--ground)] px-3 py-4 transition-transform duration-200 lg:sticky lg:top-0 lg:h-svh lg:w-full lg:translate-x-0',
          mobileSidebarOpen ? 'translate-x-0 border-r border-[var(--border)]' : '-translate-x-full',
        )}
      >
        <div className="flex items-center justify-between px-2 pb-4">
          <Link
            to="/dashboard"
            className="flex items-center gap-2.5 font-semibold text-sm text-[var(--text)]"
            onClick={() => setMobileSidebarOpen(false)}
          >
            <BrandMark />
            <span>TOEIC Vocabulary AI</span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden h-8 w-8"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Đóng menu"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <nav className="flex-1 overflow-y-auto space-y-5 pr-1">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="px-2.5 pb-1.5 text-xs font-medium text-[var(--faint)]">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.to === '/admin'}
                        onClick={() => setMobileSidebarOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            'flex h-8 items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 text-sm transition-colors',
                            isActive
                              ? 'bg-[var(--active)] font-medium text-[var(--text)]'
                              : 'text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--text)]',
                          )
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="mt-3 border-t border-[var(--border)] pt-3 space-y-2">
          <div className="px-2.5">
            <p className="text-xs font-medium text-[var(--text)] truncate">
              {profile?.full_name || user?.email || 'Học viên TOEIC'}
            </p>
            <p className="text-xs text-[var(--muted)] truncate">
              Mục tiêu {profile?.target_toeic_score ?? 750} điểm
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-[var(--muted)]"
            onClick={handleSignOut}
          >
            <LogOut className="h-4 w-4" />
            Đăng xuất
          </Button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-col lg:pr-2 lg:pb-2">
        {/* Top Bar (48px) */}
        <header className="flex h-12 shrink-0 items-center justify-between px-4 lg:px-3 bg-[var(--ground)]">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden h-8 w-8"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Mở menu điều hướng"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <span className="text-xs font-medium text-[var(--muted)] hidden sm:inline">
              Không gian luyện thi TOEIC thông minh
            </span>
          </div>

          <div className="flex items-center gap-1.5 relative">
            <Link to="/upload">
              <Button variant="outline" size="sm" className="h-8 text-xs">
                <FileUp className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Tải tài liệu</span>
              </Button>
            </Link>

            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label="Chuyển chế độ Sáng / Tối"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className="relative h-8 w-8"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Thông báo"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute right-1 top-1 flex h-2 w-2 rounded-full bg-[var(--accent)]" />
              )}
            </Button>

            {notifOpen && (
              <div className="absolute right-0 top-10 z-50 w-80 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg">
                <div className="flex items-center justify-between pb-2 border-b border-[var(--rule)]">
                  <span className="text-xs font-semibold">Thông báo ({unreadCount} chưa đọc)</span>
                  <button
                    type="button"
                    className="text-xs text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    onClick={() => setNotifOpen(false)}
                  >
                    Đóng
                  </button>
                </div>
                <div className="mt-2 max-h-64 overflow-y-auto space-y-2">
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[var(--muted)]">
                      Chưa có thông báo mới.
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => void handleMarkRead(n.id, n.action_url)}
                        className={cn(
                          'w-full text-left rounded-md p-2 text-xs transition-colors cursor-pointer',
                          n.is_read
                            ? 'text-[var(--muted)] hover:bg-[var(--raised)]'
                            : 'bg-[var(--accent-soft)]/50 text-[var(--text)] hover:bg-[var(--accent-soft)]',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">{n.title}</span>
                          {n.is_read && <CheckCircle2 className="h-3.5 w-3.5 text-[var(--positive)] shrink-0" />}
                        </div>
                        <p className="mt-0.5 text-[var(--muted)] line-clamp-2">{n.body}</p>
                        <p className="mt-1 text-[11px] text-[var(--faint)]">{formatDateTimeVi(n.created_at)}</p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Framed White Work Sheet */}
        <main className="flex-1 bg-[var(--surface)] border-t border-[var(--border)] lg:border lg:rounded-[var(--radius-sheet)] p-4 sm:p-6 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
