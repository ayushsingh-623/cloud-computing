import { NavLink, useNavigate } from 'react-router-dom';
import {
  Clock,
  FolderOpen,
  HardDrive,
  LayoutDashboard,
  Link2,
  LogOut,
  Settings,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { useToast } from '../../context/ToastContext';
import type { DashboardStats } from '../../types';
import { formatBytes, getInitials } from '../../utils/format';
import { BrandMark } from '../common/BrandMark';

interface SidebarProps {
  stats: DashboardStats | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ stats, mobileOpen, onCloseMobile }: SidebarProps) {
  const { user, logout } = useAuth();
  const { t } = useLocale();
  const { notify } = useToast();
  const navigate = useNavigate();

  const navItems = [
    { to: '/', label: t.navOverview, icon: LayoutDashboard, end: true, count: null },
    { to: '/files', label: t.navMyFiles, icon: FolderOpen, end: false, count: stats?.totalFiles ?? null },
    { to: '/recent', label: t.navRecent, icon: Clock, end: true, count: null },
    { to: '/starred', label: t.navStarred, icon: Star, end: true, count: stats?.starredCount ?? null },
    { to: '/shared', label: t.navShared, icon: Link2, end: true, count: stats?.sharedCount ?? null },
    { to: '/trash', label: t.navTrash, icon: Trash2, end: true, count: stats?.trashCount ?? null },
    { to: '/settings', label: t.navSettings, icon: Settings, end: true, count: null },
  ];

  const storageUsed = stats?.storageUsed ?? user?.storageUsed ?? 0;
  const storageLimit = stats?.storageLimit ?? user?.storageLimit ?? 5 * 1024 * 1024 * 1024;
  const rawPct = storageLimit > 0 ? (storageUsed / storageLimit) * 100 : 0;
  const displayBarPct = storageUsed > 0 ? Math.max(2, Math.min(100, rawPct)) : 0;

  const handleLogout = async () => {
    await logout();
    notify('Signed out of CloudVault.', 'info');
    navigate('/login');
  };

  const content = (
    <div className="flex h-full flex-col bg-slate-50 dark:bg-[#0F141F] border-r border-slate-200 dark:border-slate-800/90">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200/80 dark:border-slate-800/80 shrink-0">
        <NavLink
          to="/"
          onClick={onCloseMobile}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          <BrandMark />
        </NavLink>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-2 -mr-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-md"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                `group flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                  isActive
                    ? 'bg-white dark:bg-slate-800/90 text-slate-900 dark:text-slate-50 shadow-[0_1px_2px_rgba(15,23,42,0.05)] ring-1 ring-slate-200/90 dark:ring-slate-700/70'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-100'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        isActive
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== null && item.count > 0 && (
                    <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                      {item.count}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Storage usage summary */}
      <div className="px-4 py-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
            <HardDrive className="h-3.5 w-3.5 text-slate-400" />
            {t.storageLabel}
          </span>
          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {rawPct < 0.1 && storageUsed > 0 ? '<0.1%' : `${rawPct.toFixed(1)}%`}
          </span>
        </div>
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
          role="progressbar"
          aria-valuenow={Math.round(rawPct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Storage used"
        >
          <div
            className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
            style={{ width: `${displayBarPct}%` }}
          />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          {formatBytes(storageUsed)} of {formatBytes(storageLimit, 0)}
        </p>
      </div>

      {/* Account footer */}
      {user && (
        <div className="px-3 py-3 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center gap-2.5 shrink-0">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center shrink-0">
              {getInitials(user.name)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate leading-tight">
              {user.name}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate leading-tight mt-0.5">
              {user.isDemo ? 'Sandbox workspace' : user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title={t.signOut}
            aria-label={t.signOut}
            className="p-2 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">{content}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-xl">{content}</aside>
        </div>
      )}
    </>
  );
}
