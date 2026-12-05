import { useEffect, useState } from 'react';
import { Download, Link2, Loader2, Star } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { extractApiError, fileApi } from '../../services/api';
import type { FileItem } from '../../types';
import {
  CATEGORY_META,
  formatBytes,
  formatDateTime,
  triggerSafeDownload,
} from '../../utils/format';
import { FileTypeIcon } from '../common/FileTypeIcon';
import { Modal } from './Modal';

interface PreviewModalProps {
  file: FileItem | null;
  onClose: () => void;
  onShare?: (file: FileItem) => void;
  onToggleStar?: (file: FileItem) => void;
}

const TEXT_MIMES = new Set(['text/plain', 'text/markdown', 'text/csv', 'application/json']);

export function PreviewModal({ file, onClose, onShare, onToggleStar }: PreviewModalProps) {
  const { notify } = useToast();
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setSignedUrl(null);
      setTextContent(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setSignedUrl(null);
    setTextContent(null);

    (async () => {
      try {
        if (!file.canPreviewInline) {
          setLoading(false);
          return;
        }
        const res = await fileApi.getDownloadUrl(file.id, 'inline');
        if (cancelled) return;
        setSignedUrl(res.downloadUrl);

        const mime = file.mimeType.split(';')[0].trim().toLowerCase();
        if (TEXT_MIMES.has(mime)) {
          const textRes = await fetch(res.downloadUrl);
          if (!textRes.ok) throw new Error('Unable to load text preview.');
          const raw = await textRes.text();
          if (!cancelled) {
            setTextContent(raw.slice(0, 60000));
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(extractApiError(err, 'Preview could not be loaded.'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [file]);

  const handleDownload = async () => {
    if (!file) return;
    try {
      const res = await fileApi.getDownloadUrl(file.id, 'attachment');
      triggerSafeDownload(res.downloadUrl, res.fileName);
    } catch (err) {
      notify(extractApiError(err, 'Download failed.'), 'error');
    }
  };

  if (!file) return null;

  const mime = file.mimeType.split(';')[0].trim().toLowerCase();
  const isImage = mime.startsWith('image/');
  const isPdf = mime === 'application/pdf';
  const isAudio = mime.startsWith('audio/');
  const isVideo = mime.startsWith('video/');
  const isText = TEXT_MIMES.has(mime);

  return (
    <Modal
      open={Boolean(file)}
      onClose={onClose}
      title={file.originalName}
      subtitle={`${CATEGORY_META[file.fileCategory].label} · ${formatBytes(file.fileSize)} · Uploaded ${formatDateTime(file.uploadedAt)}`}
      size="xl"
    >
      <div className="space-y-5">
        {/* Preview viewport */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 overflow-hidden min-h-[260px] flex items-center justify-center">
          {loading ? (
            <div className="flex flex-col items-center gap-2 py-16 text-slate-500 dark:text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin text-blue-600 dark:text-blue-400" />
              <span className="text-xs">Authorizing signed preview URL...</span>
            </div>
          ) : error ? (
            <div className="py-12 px-6 text-center text-sm text-red-600 dark:text-red-400">
              {error}
            </div>
          ) : !file.canPreviewInline || !signedUrl ? (
            <div className="py-16 px-6 text-center space-y-3">
              <div className="mx-auto h-12 w-12 rounded-lg bg-slate-200/70 dark:bg-slate-800 flex items-center justify-center">
                <FileTypeIcon category={file.fileCategory} fileName={file.originalName} className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Inline preview is unavailable for this file type
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">{file.mimeType}</p>
            </div>
          ) : isImage ? (
            <img
              src={signedUrl}
              alt={file.originalName}
              referrerPolicy="no-referrer"
              className="max-h-[58vh] w-auto object-contain"
            />
          ) : isPdf ? (
            <iframe
              src={signedUrl}
              title={file.originalName}
              className="w-full h-[58vh] bg-white"
            />
          ) : isVideo ? (
            <video src={signedUrl} controls className="max-h-[58vh] w-full bg-black">
              Your browser does not support video playback.
            </video>
          ) : isAudio ? (
            <div className="w-full max-w-md py-16 px-6 flex flex-col items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 flex items-center justify-center">
                <FileTypeIcon category="audio" fileName={file.originalName} className="h-6 w-6" />
              </div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 text-center truncate max-w-full">
                {file.originalName}
              </p>
              <audio src={signedUrl} controls className="w-full">
                Your browser does not support audio playback.
              </audio>
            </div>
          ) : isText && textContent !== null ? (
            <pre className="w-full max-h-[56vh] overflow-auto p-5 text-xs leading-relaxed font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words text-left self-start">
              {textContent}
            </pre>
          ) : null}
        </div>

        {/* Metadata bar & actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1 border-t border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1 min-w-0">
            <p className="truncate font-mono">
              Key: <span className="text-slate-700 dark:text-slate-300">{file.objectKey}</span>
            </p>
            <p className="font-mono">
              ETag: <span className="text-slate-700 dark:text-slate-300">{file.etag || 'verified'}</span>
              {file.folderName && (
                <>
                  <span className="mx-2 font-sans" aria-hidden="true">·</span>
                  <span className="font-sans">Folder: {file.folderName}</span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleStar && (
              <button
                type="button"
                onClick={() => onToggleStar(file)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    file.isStarred ? 'fill-amber-400 text-amber-500' : 'text-slate-400'
                  }`}
                />
                <span>{file.isStarred ? 'Starred' : 'Star'}</span>
              </button>
            )}
            {onShare && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onShare(file);
                }}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDownload}
              className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
