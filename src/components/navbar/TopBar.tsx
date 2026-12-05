import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, Moon, Search, Sun, Upload, X } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useTheme } from '../../context/ThemeContext';

interface TopBarProps {
  onOpenMobileMenu: () => void;
  onOpenUpload: () => void;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
}

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Overview',
  '/files': 'My Files',
  '/recent': 'Recent',
  '/starred': 'Starred',
  '/shared': 'Shared Links',
  '/trash': 'Trash',
  '/settings': 'Settings',
};

export function TopBar({
  onOpenMobileMenu,
  onOpenUpload,
  globalSearch,
  onGlobalSearchChange,
}: TopBarProps) {
  const { theme, toggleTheme } = useTheme();
  const { t } = useLocale();
  const location = useLocation();
  const navigate = useNavigate();
  const [localQuery, setLocalQuery] = useState(globalSearch);

  useEffect(() => {
    setLocalQuery(globalSearch);
  }, [globalSearch]);

  const routeTitles: Record<string, string> = {
    '/': t.navOverview,
    '/files': t.navMyFiles,
    '/recent': t.navRecent,
    '/starred': t.navStarred,
    '/shared': t.navShared,
    '/trash': t.navTrash,
    '/settings': t.navSettings,
  };

  const title = routeTitles[location.pathname] || 'CloudVault';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGlobalSearchChange(localQuery);
    if (localQuery.trim() && location.pathname === '/') {
      navigate('/files');
    }
  };

  const handleChange = (value: string) => {
    setLocalQuery(value);
    onGlobalSearchChange(value);
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#0B0F17]/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8">
      {/* Left: Mobile toggle + current section */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 -ml-2 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
          {title}
        </h1>
      </div>

      {/* Center: Live workspace search */}
      <form
        onSubmit={handleSubmit}
        className="hidden sm:flex items-center flex-1 max-w-md relative"
        role="search"
      >
        <Search className="h-4 w-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          type="search"
          value={localQuery}
          onChange={(e) => handleChange(e.target.value)}
          placeholder={t.searchPlaceholder}
          aria-label={t.searchPlaceholder}
          className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 dark:focus:border-blue-500 focus:outline-none transition-colors"
        />
        {localQuery && (
          <button
            type="button"
            onClick={() => handleChange('')}
            aria-label="Clear search"
            className="absolute right-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </form>

      {/* Right: Theme switch + primary Upload CTA */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onOpenUpload}
          className="h-9 px-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <Upload className="h-4 w-4" />
          <span>{t.uploadBtn}</span>
        </button>
      </div>
    </header>
  );
}
