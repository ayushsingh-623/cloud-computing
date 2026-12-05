import { useCallback, useEffect, useState } from 'react';
import { Link2, Plus, ShieldOff } from 'lucide-react';
import { FileTypeIcon } from '../../components/common/FileTypeIcon';
import { useWorkspace } from '../../components/layout/AppLayout';
import { Modal } from '../../components/modals/Modal';
import { ShareModal } from '../../components/modals/ShareModal';
import { useToast } from '../../context/ToastContext';
import { extractApiError, fileApi, shareApi } from '../../services/api';
import type { FileItem, ShareItem } from '../../types';
import { formatBytes, formatDate, formatExpiry, SHARE_STATUS_META } from '../../utils/format';

export function SharedPage() {
  const { notify } = useToast();
  const { refreshVersion, refreshWorkspace, globalSearch } = useWorkspace();

  const [shares, setShares] = useState<ShareItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [allFiles, setAllFiles] = useState<FileItem[]>([]);
  const [selectedFileForShare, setSelectedFileForShare] = useState<FileItem | null>(null);

  const loadShares = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await shareApi.list();
      setShares(list);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load shared links.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShares();
  }, [loadShares, refreshVersion]);

  const openFilePicker = async () => {
    setPickerOpen(true);
    try {
      const res = await fileApi.list({ view: 'all' });
      setAllFiles(res.files);
    } catch {
      setAllFiles([]);
    }
  };

  const handleRevoke = async (shareId: string) => {
    setRevokingId(shareId);
    try {
      await shareApi.revoke(shareId);
      notify('Share link revoked immediately.', 'info');
      await loadShares();
      refreshWorkspace();
    } catch (err) {
      notify(extractApiError(err, 'Could not revoke link.'), 'error');
    } finally {
      setRevokingId(null);
    }
  };

  const query = globalSearch.trim().toLowerCase();
  const visibleShares = shares.filter((s) => {
    if (filter === 'active' && s.status !== 'active') return false;
    if (filter === 'inactive' && s.status === 'active') return false;
    if (query && !s.fileName.toLowerCase().includes(query)) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Shared Links
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Audit expiring access tokens, monitor download counts, and revoke links at any time.
          </p>
        </div>
        <button
          type="button"
          onClick={openFilePicker}
          className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>New share link</span>
        </button>
      </div>

      {/* Status filter tabs */}
      <div
        role="tablist"
        aria-label="Filter share links by status"
        className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
      >
        {(
          [
            { id: 'all', label: 'All links' },
            { id: 'active', label: 'Active' },
            { id: 'inactive', label: 'Expired or revoked' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={filter === tab.id}
            onClick={() => setFilter(tab.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              filter === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 p-5 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      ) : loading ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-14 px-4 flex items-center justify-between animate-pulse">
              <div className="h-3.5 w-48 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      ) : visibleShares.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-800 py-16 px-6 text-center space-y-3">
          <Link2 className="h-7 w-7 text-slate-400 mx-auto" />
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            No share links match this view
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Create an expiring link for any file to share read-only access securely without exposing your bucket.
          </p>
          <button
            type="button"
            onClick={openFilePicker}
            className="mt-2 h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Create share link</span>
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pl-4 pr-3 font-medium">File</th>
                <th className="py-2.5 px-3 font-medium hidden md:table-cell">Token reference</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-3 font-medium text-right hidden sm:table-cell">Downloads</th>
                <th className="py-2.5 px-3 font-medium text-right hidden lg:table-cell">Expiration</th>
                <th className="py-2.5 pl-3 pr-4 font-medium text-right w-24">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {visibleShares.map((share) => {
                const statusInfo = SHARE_STATUS_META[share.status];
                return (
                  <tr
                    key={share.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 pl-4 pr-3 max-w-[280px]">
                      <div className="flex items-center gap-3 min-w-0">
                        <FileTypeIcon
                          category={share.fileCategory}
                          fileName={share.fileName}
                          className="h-4 w-4 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {share.fileName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {formatBytes(share.fileSize)}
                            <span className="mx-1.5 font-sans" aria-hidden="true">·</span>
                            <span className="font-sans">Created {formatDate(share.createdAt)}</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-500 dark:text-slate-400 hidden md:table-cell whitespace-nowrap">
                      /s/{share.tokenPreview}
                    </td>
                    <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                      <span className={statusInfo.textClass}>{statusInfo.label}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell whitespace-nowrap">
                      {share.downloadCount}
                      {share.maxDownloads !== null ? ` / ${share.maxDownloads}` : ''}
                    </td>
                    <td className="py-3 px-3 text-right text-xs text-slate-500 dark:text-slate-400 hidden lg:table-cell whitespace-nowrap">
                      {share.status === 'active'
                        ? formatExpiry(share.expiresAt)
                        : formatDate(share.expiresAt)}
                    </td>
                    <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                      {share.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => handleRevoke(share.id)}
                          disabled={revokingId === share.id}
                          className="px-2.5 py-1.5 rounded-md text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1 transition-colors"
                        >
                          <ShieldOff className="h-3.5 w-3.5" />
                          <span>Revoke</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Select file to share modal */}
      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Choose a file to share"
        subtitle="Select any active file in your vault to mint an expiring link."
        size="md"
      >
        {allFiles.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
            No active files available to share. Upload a file first.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto -mx-2">
            {allFiles.map((file) => (
              <button
                key={file.id}
                type="button"
                onClick={() => {
                  setPickerOpen(false);
                  setSelectedFileForShare(file);
                }}
                className="w-full px-3 py-2.5 flex items-center justify-between gap-3 text-left rounded-md hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <FileTypeIcon
                    category={file.fileCategory}
                    fileName={file.originalName}
                    className="h-4 w-4 shrink-0"
                  />
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {file.originalName}
                  </span>
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-400 shrink-0">
                  {formatBytes(file.fileSize)}
                </span>
              </button>
            ))}
          </div>
        )}
      </Modal>

      <ShareModal
        file={selectedFileForShare}
        onClose={() => setSelectedFileForShare(null)}
        onChanged={() => {
          loadShares();
          refreshWorkspace();
        }}
      />
    </div>
  );
}
