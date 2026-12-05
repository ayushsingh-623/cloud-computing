import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Loader2, Moon, Sun } from 'lucide-react';
import { BrandMark } from '../../components/common/BrandMark';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { extractApiError } from '../../services/api';

interface AuthPageProps {
  mode: 'login' | 'register';
}

export function AuthPage({ mode }: AuthPageProps) {
  const { login, register, startDemo } = useAuth();
  const { language, setLanguage } = useLocale();
  const { theme, toggleTheme } = useTheme();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [includeStarterFiles, setIncludeStarterFiles] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRegister = mode === 'register';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isRegister) {
        await register({ name, email, password, includeStarterFiles });
        notify('Account created. Welcome to CloudVault.', 'success');
      } else {
        await login(email, password);
        notify('Welcome back.', 'success');
      }
      navigate('/');
    } catch (err) {
      setError(extractApiError(err, 'Authentication failed. Please check your details.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    setError(null);
    setDemoLoading(true);
    try {
      await startDemo();
      notify('Sandbox workspace ready.', 'info');
      navigate('/');
    } catch (err) {
      setError(extractApiError(err, 'Could not start sandbox workspace.'));
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      {/* Left architectural brand panel */}
      <div className="relative hidden lg:flex lg:col-span-6 flex-col justify-between p-12 overflow-hidden bg-slate-900">
        <img
          src="/src/assets/images/sample_architecture_hq_1796480691366.jpg"
          alt="Modern glass and concrete architecture"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/55"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <span className="inline-flex items-center gap-2.5 text-white">
            <span className="h-7 w-7 inline-flex items-center justify-center rounded-md bg-blue-600 text-white">
              <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2.1">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M7.5 18h9.25a3.75 3.75 0 0 0 .64-7.44A5.25 5.25 0 0 0 7.1 9.1 3.75 3.75 0 0 0 7.5 18Z"
                />
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 11.25v3.25" />
              </svg>
            </span>
            <span className="font-display text-[17px] font-semibold tracking-tight">CloudVault</span>
          </span>
        </div>

        <div className="relative z-10 max-w-md space-y-4">
          <h1 className="font-display text-3xl xl:text-4xl font-semibold tracking-tight text-white leading-tight">
            Private cloud storage built for clarity and control.
          </h1>
          <p className="text-sm text-slate-200 leading-relaxed">
            Upload directly through short-lived pre-signed URLs, organize files in nested folders, and share expiring access links with instant revocation.
          </p>
        </div>
      </div>

      {/* Right form column */}
      <div className="lg:col-span-6 flex flex-col justify-between px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <div className="lg:hidden">
            <BrandMark />
          </div>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setLanguage('en-IN')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  language === 'en-IN'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('hi')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  language === 'hi'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                हिन्दी
              </button>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="w-full max-w-sm mx-auto my-auto py-8 space-y-6">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {isRegister ? 'Create your account' : 'Sign in to CloudVault'}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {isRegister
                ? 'Start with 5 GB of private cloud storage.'
                : 'Enter your email and password to access your files.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Priya Nair"
                  autoComplete="name"
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.in"
                autoComplete="email"
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={isRegister ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isRegister ? 'At least 8 characters' : 'Enter your password'}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              />
              {isRegister && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Must be at least 8 characters and include letters and numbers.
                </p>
              )}
            </div>

            {isRegister && (
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 select-none">
                <input
                  type="checkbox"
                  checked={includeStarterFiles}
                  onChange={(e) => setIncludeStarterFiles(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500"
                />
                <span>Include sample folders and preview files</span>
              </label>
            )}

            <button
              type="submit"
              disabled={submitting || demoLoading}
              className="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{isRegister ? 'Create account' : 'Sign in'}</span>
            </button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-slate-200 dark:border-slate-800" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-white dark:bg-[#0B0F17] px-2.5 text-slate-400">or</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDemo}
            disabled={demoLoading || submitting}
            className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            {demoLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>Launch sandbox workspace</span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </>
            )}
          </button>

          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
            {isRegister ? (
              <>
                Already have an account?{' '}
                <Link to="/login" className="font-medium text-blue-600 dark:text-blue-400 hover:underline">
                  Sign in
                </Link>
              </>
            ) : (
              <>
                New to CloudVault?{' '}
                <Link to="/register" className="font-medium text-blue-600 dark:text-blue-400 hover:underline">
                  Create account
                </Link>
              </>
            )}
          </p>
        </div>

        <p className="text-center text-xs text-slate-400 dark:text-slate-500">
          CloudVault India · Mumbai (ap-south-1) ready
        </p>
      </div>
    </div>
  );
}
