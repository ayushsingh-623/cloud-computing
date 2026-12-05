import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, ExternalLink, Link2, Loader2, ShieldOff } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { extractApiError, shareApi } from '../../services/api';
import type { FileItem, ShareItem } from '../../types';
import { formatExpiry, SHARE_STATUS_META } from '../../utils/format';
import { Modal } from './Modal';

interface ShareModalProps {
  file: FileItem | null;
  onClose: () => void;
  onChanged?: () => void;
}

const EXPIRY_OPTIONS = [
  { label: '1 hour', hours: 1 },
  { label: '24 hours', hours: 24 },
  { label: '3 days', hours: 72 },
  { label: '7 days', hours: 168 },
  { label: '30 days', hours: 720 },
];

export function ShareModal({ file, onClose, onChanged }: ShareModalProps) {
  const { notify } = useToast();
  const [expiresInHours, setExpiresInHours] = useState(72);
  const [maxDownloads, setMaxDownloads] = useState<string>('');
  const [creating, setCreating] = useState(false);
  const [latestLink, setLatestLink] = useState<{ url: string; path: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [shares, setShares] = useState<ShareItem[]>([]);
  const [loadingShares, setLoadingShares] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const loadShares = useCallback(async () => {
    if (!file) return;
    setLoadingShares(true);
    try {
      const items = await shareApi.list(file.id);
      setShares(items);
    } catch {
      setShares([]);
    } finally {
      setLoadingShares(false);
    }
  }, [file]);

  useEffect(() => {
    if (file) {
      setLatestLink(null);
      setCopied(false);
      loadShares();
    }
  }, [file, loadShares]);

  const handleCreate = async () => {
    if (!file) return;
    setCreating(true);
    try {
      const parsedLimit = maxDownloads.trim() ? Number.parseInt(maxDownloads.trim(), 10) : null;
      const result = await shareApi.create({
        fileId: file.id,
        expiresInHours,
        maxDownloads: parsedLimit && parsedLimit > 0 ? parsedLimit : null,
      });
      const fullUrl = `${window.location.origin}${result.sharePath}`;
      setLatestLink({ url: fullUrl, path: result.sharePath });
      setCopied(false);
      await loadShares();
      onChanged?.();
      notify('Secure share link created.', 'success');
    } catch (err) {
      notify(extractApiError(err, 'Could not create share link.'), 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async () => {
    if (!latestLink) return;
    try {
      await navigator.clipboard.writeText(latestLink.url);
      setCopied(true);
      notify('Share link copied to clipboard.', 'success');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      notify('Select and copy the URL manually.', 'info');
    }
  };

  const handleCopyMessage = async () => {
    if (!latestLink || !file) return;
    const expiryLabel = EXPIRY_OPTIONS.find((o) => o.hours === expiresInHours)?.label || `${expiresInHours}h`;
    const msg = `CloudVault file shared with you: ${file.originalName} (expires in ${expiryLabel})\n${latestLink.url}`;
    try {
      await navigator.clipboard.writeText(msg);
      notify('Share message copied for WhatsApp or email.', 'success');
    } catch {
      notify('Select and copy the URL manually.', 'info');
    }
  };

  const handleRevoke = async (shareId: string) => {
    setRevokingId(shareId);
    try {
      await shareApi.revoke(shareId);
      await loadShares();
      onChanged?.();
      notify('Share link revoked.', 'info');
    } catch (err) {
      notify(extractApiError(err, 'Could not revoke share link.'), 'error');
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <Modal
      open={Boolean(file)}
      onClose={onClose}
      title={file ? `Share "${file.originalName}"` : 'Share file'}
      subtitle="Generate an expiring link backed by a hashed cryptographic token."
      size="lg"
    >
      <div className="space-y-6">
        {/* Link generator form */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="share-expiry"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Link expiration
            </label>
            <select
              id="share-expiry"
              value={expiresInHours}
              onChange={(e) => setExpiresInHours(Number(e.target.value))}
              className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              {EXPIRY_OPTIONS.map((opt) => (
                <option key={opt.hours} value={opt.hours}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="share-max-downloads"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Download limit (optional)
            </label>
            <input
              id="share-max-downloads"
              type="number"
              min={1}
              max={1000}
              value={maxDownloads}
              onChange={(e) => setMaxDownloads(e.target.value)}
              placeholder="Unlimited"
              className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleCreate}
          disabled={creating}
          className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
        >
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
          <span>Generate share link</span>
        </button>

        {/* Newly minted link display (shown once since server stores only SHA-256 hash) */}
        {latestLink && (
          <div className="rounded-lg border border-blue-200 dark:border-blue-900/70 bg-blue-50/60 dark:bg-blue-950/30 p-4 space-y-2.5">
            <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
              Copy this link now. For security, only its SHA-256 hash is stored on the server.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={latestLink.url}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Generated share URL"
                className="flex-1 h-9 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-mono text-xs text-slate-800 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="h-9 px-3.5 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy link'}</span>
              </button>
              <button
                type="button"
                onClick={handleCopyMessage}
                className="h-9 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center justify-center whitespace-nowrap shrink-0 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Copy note
              </button>
              <Link
                to={latestLink.path}
                onClick={onClose}
                className="h-9 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Preview</span>
              </Link>
            </div>
          </div>
        )}

        {/* Existing share links */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Existing links for this file
          </h3>
          {loadingShares ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3">Loading links...</p>
          ) : shares.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
              No share links have been created for this file yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {shares.map((share) => {
                const statusInfo = SHARE_STATUS_META[share.status];
                return (
                  <div
                    key={share.id}
                    className="py-2.5 flex items-center justify-between gap-4 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-slate-700 dark:text-slate-300 truncate">
                        /s/{share.tokenPreview}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className={`font-medium ${statusInfo.textClass}`}>
                          {statusInfo.label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatExpiry(share.expiresAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {share.downloadCount}
                          {share.maxDownloads !== null ? ` / ${share.maxDownloads}` : ''} downloads
                        </span>
                      </p>
                    </div>
                    {share.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => handleRevoke(share.id)}
                        disabled={revokingId === share.id}
                        className="px-2.5 py-1.5 rounded-md text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        <span>Revoke</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
