import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Download, Link2, Star, Upload } from 'lucide-react';
import { FileTypeIcon } from '../../components/common/FileTypeIcon';
import { useWorkspace } from '../../components/layout/AppLayout';
import { PreviewModal } from '../../components/modals/PreviewModal';
import { ShareModal } from '../../components/modals/ShareModal';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { useToast } from '../../context/ToastContext';
import { dashboardApi, extractApiError, fileApi } from '../../services/api';
import type { FileItem } from '../../types';
import {
  CATEGORY_META,
  formatBytes,
  formatRelativeTime,
  triggerSafeDownload,
} from '../../utils/format';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage() {
  const { user } = useAuth();
  const { t } = useLocale();
  const { notify } = useToast();
  const navigate = useNavigate();
  const { stats, refreshVersion, refreshWorkspace, openUploadModal } = useWorkspace();

  const [recentFiles, setRecentFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [shareFile, setShareFile] = useState<FileItem | null>(null);

  const loadRecent = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const files = await dashboardApi.getRecentFiles(8);
      setRecentFiles(files);
    } catch (err) {
      setError(extractApiError(err, 'Could not load recent files.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecent();
  }, [loadRecent, refreshVersion]);

  const handleDownload = async (file: FileItem) => {
    try {
      const res = await fileApi.getDownloadUrl(file.id, 'attachment');
      triggerSafeDownload(res.downloadUrl, res.fileName);
    } catch (err) {
      notify(extractApiError(err, 'Could not download file.'), 'error');
    }
  };

  const handleToggleStar = async (file: FileItem) => {
    try {
      const updated = await fileApi.toggleStar(file.id);
      setRecentFiles((prev) => prev.map((f) => (f.id === file.id ? updated : f)));
      if (previewFile?.id === file.id) setPreviewFile(updated);
      refreshWorkspace();
    } catch (err) {
      notify(extractApiError(err, 'Could not update star.'), 'error');
    }
  };

  const firstName = user?.name?.split(/\s+/)[0] || 'there';
  const totalUsed = stats?.storageUsed ?? user?.storageUsed ?? 0;
  const totalLimit = stats?.storageLimit ?? user?.storageLimit ?? 5 * 1024 * 1024 * 1024;
  const available = stats?.availableStorage ?? Math.max(0, totalLimit - totalUsed);
  const usagePct = totalLimit > 0 ? (totalUsed / totalLimit) * 100 : 0;

  const recentImages = recentFiles.filter((f) => f.fileCategory === 'image' && f.thumbnailUrl).slice(0, 3);

  return (
    <div className="space-y-8">
      {/* Welcome header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {t.greetingMorning}, {firstName}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {user?.isDemo
              ? 'You are exploring an isolated sandbox workspace with Indian sample files.'
              : 'Your private cloud storage overview and recent file activity.'}
          </p>
        </div>
        <Link
          to="/files"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
        >
          <span>{t.openAllFiles}</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* 4-column flat hairline KPI strip */}
      <section
        aria-label="Storage summary metrics"
        className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] divide-y lg:divide-y-0 divide-x-0 sm:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden"
      >
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.totalFiles}</p>
          <p className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 mt-1.5 tabular-nums">
            {stats ? stats.totalFiles : '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {stats ? `${stats.totalFolders} folders` : 'Loading...'}
          </p>
        </div>

        <div className="p-5 border-l border-slate-200 dark:border-slate-800 sm:border-l-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.storageConsumed}</p>
          <p className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 mt-1.5 tabular-nums">
            {formatBytes(totalUsed)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {usagePct < 0.1 && totalUsed > 0 ? '<0.1%' : `${usagePct.toFixed(1)}%`} of {formatBytes(totalLimit, 0)}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.availableSpace}</p>
          <p className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 mt-1.5 tabular-nums">
            {formatBytes(available)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {stats && stats.trashCount > 0
              ? `${formatBytes(stats.trashSize)} in Trash`
              : 'Trash empty'}
          </p>
        </div>

        <div className="p-5 border-l border-slate-200 dark:border-slate-800 sm:border-l-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.sharedAndStarred}</p>
          <p className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 mt-1.5 tabular-nums">
            {stats ? stats.sharedCount : '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {stats ? `active links · ${stats.starredCount} starred` : 'Loading...'}
          </p>
        </div>
      </section>

      {/* Storage distribution + visual media highlights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Category Distribution */}
        <section
          aria-label="Storage distribution by file type"
          className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 flex flex-col justify-between gap-6"
        >
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t.fileTypeDistribution}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Proportional breakdown of active objects in your vault
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {formatBytes(totalUsed)} used
              </span>
            </div>

            {/* Proportional stacked bar */}
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex gap-0.5">
              {(stats?.categoryBreakdown || []).map((item) => {
                if (item.totalSize <= 0) return null;
                const widthPct = totalUsed > 0 ? Math.max(2, (item.totalSize / totalUsed) * 100) : 0;
                return (
                  <button
                    key={item.category}
                    type="button"
                    title={`${CATEGORY_META[item.category].plural}: ${formatBytes(item.totalSize)}`}
                    onClick={() => navigate(`/files?category=${item.category}`)}
                    className={`h-full ${CATEGORY_META[item.category].barClass} hover:opacity-85 transition-opacity`}
                    style={{ width: `${widthPct}%` }}
                  />
                );
              })}
            </div>
          </div>

          {/* Category rows */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {(stats?.categoryBreakdown || []).map((item) => {
              const meta = CATEGORY_META[item.category];
              return (
                <button
                  key={item.category}
                  type="button"
                  onClick={() => navigate(`/files?category=${item.category}`)}
                  className="w-full py-2.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-md transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`h-2.5 w-2.5 rounded-sm shrink-0 ${meta.barClass}`} aria-hidden="true" />
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {meta.plural}
                    </span>
                    <span className="text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                      {item.count} {item.count === 1 ? 'file' : 'files'}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 shrink-0 font-mono text-xs tabular-nums">
                    <span className="text-slate-400 dark:text-slate-500 hidden sm:inline">
                      {item.shareOfUsedPercent.toFixed(1)}%
                    </span>
                    <span className="text-slate-700 dark:text-slate-200 w-20 text-right">
                      {formatBytes(item.totalSize)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Recent Media Preview Panel */}
        <section
          aria-label="Recent image previews"
          className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Recent images
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Served via short-lived signed URLs
              </p>
            </div>
            <Link
              to="/files?category=image"
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              View all
            </Link>
          </div>

          {recentImages.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 flex-1">
              <button
                type="button"
                onClick={() => setPreviewFile(recentImages[0])}
                className="group relative aspect-[16/9] w-full rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-900 text-left"
              >
                <img
                  src={recentImages[0].thumbnailUrl!}
                  alt={recentImages[0].originalName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3.5 py-2.5">
                  <p className="text-xs font-medium text-white truncate">
                    {recentImages[0].originalName}
                  </p>
                  <p className="text-[11px] text-slate-200 font-mono tabular-nums">
                    {formatBytes(recentImages[0].fileSize)}
                  </p>
                </div>
              </button>

              {recentImages.length > 1 && (
                <div className="grid grid-cols-2 gap-3">
                  {recentImages.slice(1, 3).map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setPreviewFile(img)}
                      className="group relative aspect-[4/3] w-full rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-900 text-left"
                    >
                      <img
                        src={img.thumbnailUrl!}
                        alt={img.originalName}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-2.5 py-2">
                        <p className="text-[11px] font-medium text-white truncate">
                          {img.originalName}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-800 py-10 px-4 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No images uploaded yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Upload JPG, PNG, or WebP files to see previews here.
              </p>
              <button
                type="button"
                onClick={() => openUploadModal(null)}
                className="mt-4 h-8 px-3 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload image</span>
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Recent Files Table */}
      <section aria-label="Recently accessed files" className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Recent files
          </h3>
          <Link
            to="/recent"
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            See all activity
          </Link>
        </div>

        {error ? (
          <div className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        ) : loading ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-12 px-4 flex items-center justify-between animate-pulse">
                <div className="h-3.5 w-52 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-3 w-20 rounded bg-slate-200 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        ) : recentFiles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-800 py-14 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">No files yet</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Upload your first file to start organizing your vault.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-4 pr-3 font-medium">Name</th>
                  <th className="py-2.5 px-3 font-medium hidden md:table-cell">Category</th>
                  <th className="py-2.5 px-3 font-medium hidden lg:table-cell">Folder</th>
                  <th className="py-2.5 px-3 font-medium text-right hidden sm:table-cell">Size</th>
                  <th className="py-2.5 px-3 font-medium text-right hidden sm:table-cell">Accessed</th>
                  <th className="py-2.5 pl-3 pr-4 font-medium text-right w-28">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {recentFiles.map((file) => (
                  <tr
                    key={file.id}
                    className="group hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 pl-4 pr-3 max-w-[300px]">
                      <div className="flex items-center gap-3 min-w-0">
                        <FileTypeIcon
                          category={file.fileCategory}
                          fileName={file.originalName}
                          className="h-4 w-4 shrink-0"
                        />
                        <button
                          type="button"
                          onClick={() => setPreviewFile(file)}
                          className="font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 truncate text-left transition-colors"
                        >
                          {file.originalName}
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500 dark:text-slate-400 hidden md:table-cell whitespace-nowrap">
                      {CATEGORY_META[file.fileCategory].label}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500 dark:text-slate-400 hidden lg:table-cell whitespace-nowrap truncate max-w-[160px]">
                      {file.folderName || 'My Files'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell whitespace-nowrap">
                      {formatBytes(file.fileSize)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap">
                      {formatRelativeTime(file.lastAccessedAt)}
                    </td>
                    <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleToggleStar(file)}
                          aria-label={file.isStarred ? `Unstar ${file.originalName}` : `Star ${file.originalName}`}
                          className={`p-1.5 rounded-md transition-colors ${
                            file.isStarred
                              ? 'text-amber-500'
                              : 'text-slate-300 dark:text-slate-600 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-amber-500'
                          }`}
                        >
                          <Star className={`h-3.5 w-3.5 ${file.isStarred ? 'fill-amber-400' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setShareFile(file)}
                          title="Share"
                          aria-label={`Share ${file.originalName}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Link2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(file)}
                          title="Download"
                          aria-label={`Download ${file.originalName}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <PreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
        onShare={(f) => setShareFile(f)}
        onToggleStar={handleToggleStar}
      />

      <ShareModal
        file={shareFile}
        onClose={() => setShareFile(null)}
        onChanged={refreshWorkspace}
      />
    </div>
  );
}
