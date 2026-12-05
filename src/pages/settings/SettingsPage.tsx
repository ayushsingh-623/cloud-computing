import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Moon, Sun } from 'lucide-react';
import { useWorkspace } from '../../components/layout/AppLayout';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { authApi, extractApiError } from '../../services/api';
import { formatBytes, formatDate } from '../../utils/format';

export function SettingsPage() {
  const { user, infrastructure, setUser, logout } = useAuth();
  const { stats } = useWorkspace();
  const { language, setLanguage, useIst, setUseIst, t } = useLocale();
  const { theme, setTheme } = useTheme();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [savingName, setSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSavingName(true);
    try {
      const updated = await authApi.updateProfile({ name: name.trim() });
      setUser(updated);
      notify('Profile name updated.', 'success');
    } catch (err) {
      notify(extractApiError(err, 'Could not update profile.'), 'error');
    } finally {
      setSavingName(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await authApi.updateProfile({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      notify('Password updated successfully.', 'success');
    } catch (err) {
      notify(extractApiError(err, 'Could not update password.'), 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSwitchToRegister = async () => {
    await logout();
    navigate('/register');
  };

  const storageUsed = stats?.storageUsed ?? user?.storageUsed ?? 0;
  const storageLimit = stats?.storageLimit ?? user?.storageLimit ?? 5 * 1024 * 1024 * 1024;
  const usagePct = storageLimit > 0 ? (storageUsed / storageLimit) * 100 : 0;

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {t.settingsTitle}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {t.settingsSubtitle}
        </p>
      </div>

      {/* Profile section */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Account profile
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {user?.createdAt ? `Member since ${formatDate(user.createdAt)}` : ''}
            </p>
          </div>
          {user?.isDemo && (
            <button
              type="button"
              onClick={handleSwitchToRegister}
              className="h-8 px-3 rounded-md border border-blue-200 dark:border-blue-800 text-xs font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 whitespace-nowrap self-start sm:self-auto transition-colors"
            >
              Create personal account
            </button>
          )}
        </div>

        <form onSubmit={handleSaveName} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="settings-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Full name
              </label>
              <input
                id="settings-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={2}
                maxLength={80}
                required
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-email"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Email address
              </label>
              <input
                id="settings-email"
                type="email"
                value={user?.email || ''}
                readOnly
                disabled
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-3 text-sm text-slate-500 dark:text-slate-400"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingName || !name.trim() || name.trim() === user?.name}
              className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
            >
              {savingName && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Save profile</span>
            </button>
          </div>
        </form>
      </section>

      {/* Language & IST Region */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.languageRegionTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.languageRegionSubtitle}
            </p>
          </div>
          <div
            role="radiogroup"
            aria-label="Language preference"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start sm:self-auto"
          >
            <button
              type="button"
              role="radio"
              aria-checked={language === 'en-IN'}
              onClick={() => setLanguage('en-IN')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                language === 'en-IN'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              English (India)
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={language === 'hi'}
              onClick={() => setLanguage('hi')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                language === 'hi'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              हिन्दी
            </button>
          </div>
        </div>

        <label className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 select-none">
          <span>{t.timezoneLabel} — Asia/Kolkata (UTC+05:30)</span>
          <input
            type="checkbox"
            checked={useIst}
            onChange={(e) => setUseIst(e.target.checked)}
            className="rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500"
          />
        </label>
      </section>

      {/* Appearance */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.appearanceTitle}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.appearanceSubtitle}
          </p>
        </div>
        <div
          role="radiogroup"
          aria-label="Theme preference"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start sm:self-auto"
        >
          <button
            type="button"
            role="radio"
            aria-checked={theme === 'light'}
            onClick={() => setTheme('light')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              theme === 'light'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            <span>{t.lightLabel}</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={theme === 'dark'}
            onClick={() => setTheme('dark')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              theme === 'dark'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            <span>{t.darkLabel}</span>
          </button>
        </div>
      </section>

      {/* Password & Security */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Password & authentication
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Passwords are hashed server-side with bcrypt; sessions use signed JWT tokens.
          </p>
        </div>

        {user?.isDemo ? (
          <p className="text-sm text-slate-600 dark:text-slate-400 pt-1">
            You are currently in a temporary sandbox session. Create a personal account to set a permanent password and sign in across sessions.
          </p>
        ) : (
          <form onSubmit={handleSavePassword} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="current-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Current password
                </label>
                <input
                  id="current-password"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="new-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  New password
                </label>
                <input
                  id="new-password"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 8 chars with letters & numbers"
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPassword || !currentPassword || newPassword.length < 8}
                className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-2 transition-colors"
              >
                {savingPassword && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Update password</span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Storage Quota & Runtime Configuration */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Storage & runtime configuration
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Active storage quota and server integration settings.
          </p>
        </div>

        <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">Quota usage</dt>
            <dd className="font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
              {formatBytes(storageUsed)} / {formatBytes(storageLimit, 0)} (
              {usagePct < 0.1 && storageUsed > 0 ? '<0.1%' : `${usagePct.toFixed(1)}%`})
            </dd>
          </div>
          {infrastructure && (
            <>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Object storage driver</dt>
                <dd className="text-xs text-slate-900 dark:text-slate-100 text-right">
                  {infrastructure.storageDriver}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Metadata store</dt>
                <dd className="text-xs text-slate-900 dark:text-slate-100 text-right">
                  {infrastructure.databaseDriver}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Pre-signed URL lifetime</dt>
                <dd className="font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                  {infrastructure.presignedUrlTtlSeconds}s
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Single-file upload limit</dt>
                <dd className="font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                  {formatBytes(infrastructure.maxFileSizeBytes, 0)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">AWS region / log group</dt>
                <dd className="font-mono text-xs text-slate-900 dark:text-slate-100 text-right">
                  {infrastructure.awsRegion} · {infrastructure.cloudWatchLogGroup}
                </dd>
              </div>
            </>
          )}
        </dl>
      </section>
    </div>
  );
}
