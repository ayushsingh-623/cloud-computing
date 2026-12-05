import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, Download, Loader2, Lock, Moon, Sun } from 'lucide-react';
import { BrandMark } from '../../components/common/BrandMark';
import { FileTypeIcon } from '../../components/common/FileTypeIcon';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { extractApiError, shareApi } from '../../services/api';
import type { PublicShareInfo } from '../../types';
import {
  CATEGORY_META,
  formatBytes,
  formatDateTime,
  formatExpiry,
  triggerSafeDownload,
} from '../../utils/format';

const TEXT_MIMES = new Set(['text/plain', 'text/markdown', 'text/csv', 'application/json']);

export function PublicSharePage() {
  const { token } = useParams<{ token: string }>();
  const { theme, toggleTheme } = useTheme();
  const { notify } = useToast();

  const [info, setInfo] = useState<PublicShareInfo | null>(null);
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('Missing share link token.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setTextPreview(null);

    (async () => {
      try {
        const data = await shareApi.inspectPublic(token);
        if (cancelled) return;
        setInfo(data);
        const mime = data.mimeType.split(';')[0].trim().toLowerCase();
        if (data.previewUrl && TEXT_MIMES.has(mime)) {
          const textRes = await fetch(data.previewUrl);
          if (textRes.ok) {
            const raw = await textRes.text();
            if (!cancelled) setTextPreview(raw.slice(0, 60000));
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(extractApiError(err, 'This share link is invalid, expired, or revoked.'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleDownload = async () => {
    if (!token || !info) return;
    setDownloading(true);
    try {
      const res = await shareApi.getPublicDownloadUrl(token);
      triggerSafeDownload(res.downloadUrl, res.fileName);
      setInfo((prev) => (prev ? { ...prev, downloadCount: res.downloadCount } : prev));
      notify('Download started.', 'success');
    } catch (err) {
      notify(extractApiError(err, 'Unable to authorize download.'), 'error');
    } finally {
      setDownloading(false);
    }
  };

  const mime = info?.mimeType.split(';')[0].trim().toLowerCase() || '';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      <header className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141F] px-6 flex items-center justify-between gap-8">
        <Link to="/">
          <BrandMark />
        </Link>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <Link
            to="/"
            className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center whitespace-nowrap"
          >
            Open workspace
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-3xl">
          {loading ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] py-20 flex flex-col items-center gap-3">
              <Loader2 className="h-6 w-6 animate-spin text-blue-600 dark:text-blue-400" />
              <p className="text-sm text-slate-500 dark:text-slate-400">Verifying share token...</p>
            </div>
          ) : error || !info ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-10 text-center space-y-3 max-w-md mx-auto">
              <AlertCircle className="h-8 w-8 text-red-600 dark:text-red-400 mx-auto" />
              <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Link unavailable
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                {error || 'This link cannot be accessed.'}
              </p>
              <div className="pt-2">
                <Link
                  to="/"
                  className="inline-flex items-center justify-center h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
                >
                  Return to CloudVault
                </Link>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 shrink-0">
                    <FileTypeIcon
                      category={info.fileCategory}
                      fileName={info.fileName}
                      className="h-5 w-5"
                    />
                  </div>
                  <div className="min-w-0">
                    <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {info.fileName}
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span>Shared by {info.sharedBy}</span>
                      <span aria-hidden="true">·</span>
                      <span>{CATEGORY_META[info.fileCategory].label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatBytes(info.fileSize)}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={downloading}
                  className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
                >
                  {downloading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  <span>Download</span>
                </button>
              </div>

              <div className="bg-slate-50 dark:bg-slate-950/70 min-h-[260px] flex items-center justify-center">
                {info.canPreviewInline && info.previewUrl ? (
                  mime.startsWith('image/') ? (
                    <img
                      src={info.previewUrl}
                      alt={info.fileName}
                      referrerPolicy="no-referrer"
                      className="max-h-[55vh] w-auto object-contain"
                    />
                  ) : mime === 'application/pdf' ? (
                    <iframe
                      src={info.previewUrl}
                      title={info.fileName}
                      className="w-full h-[55vh] bg-white"
                    />
                  ) : mime.startsWith('video/') ? (
                    <video src={info.previewUrl} controls className="max-h-[55vh] w-full bg-black" />
                  ) : mime.startsWith('audio/') ? (
                    <div className="w-full max-w-md py-16 px-6">
                      <audio src={info.previewUrl} controls className="w-full" />
                    </div>
                  ) : textPreview !== null ? (
                    <pre className="w-full max-h-[55vh] overflow-auto p-6 text-xs font-mono leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words self-start">
                      {textPreview}
                    </pre>
                  ) : (
                    <p className="text-xs text-slate-500">Preview ready — click Download above.</p>
                  )
                ) : (
                  <div className="py-16 px-6 text-center space-y-2">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Preview unavailable for this file format
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Use the Download button above to retrieve a temporary signed copy.
                    </p>
                  </div>
                )}
              </div>

              <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5" />
                  <span>{formatExpiry(info.expiresAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDateTime(info.expiresAt)}</span>
                </span>
                <span className="font-mono tabular-nums">
                  {info.downloadCount}
                  {info.maxDownloads !== null ? ` / ${info.maxDownloads}` : ''} downloads
                </span>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
