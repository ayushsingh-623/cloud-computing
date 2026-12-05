import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Folder, Loader2, Trash2, UploadCloud } from 'lucide-react';
import { extractApiError, fileApi, folderApi } from '../../services/api';
import type { FolderItem } from '../../types';
import { formatBytes } from '../../utils/format';
import { Modal } from './Modal';

interface UploadQueueItem {
  id: string;
  file: File;
  status: 'queued' | 'signing' | 'uploading' | 'verifying' | 'done' | 'error';
  progress: number;
  error?: string;
}

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  defaultFolderId?: string | null;
  initialFiles?: File[];
  onUploaded: (count: number) => void;
}

export function UploadModal({
  open,
  onClose,
  defaultFolderId = null,
  initialFiles,
  onUploaded,
}: UploadModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [targetFolder, setTargetFolder] = useState<string>(defaultFolderId || '');
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTargetFolder(defaultFolderId || '');
    folderApi
      .listAll()
      .then(setFolders)
      .catch(() => setFolders([]));
  }, [open, defaultFolderId]);

  useEffect(() => {
    if (open && initialFiles && initialFiles.length > 0) {
      addFiles(initialFiles);
    }
  }, [open, initialFiles]);

  const addFiles = (incoming: FileList | File[]) => {
    const arr = Array.from(incoming);
    setQueue((prev) => [
      ...prev,
      ...arr.map((file) => ({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        status: 'queued' as const,
        progress: 0,
      })),
    ]);
  };

  const removeQueued = (id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClose = () => {
    if (isUploading) return;
    setQueue([]);
    onClose();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFiles(e.dataTransfer.files);
    }
  };

  const handleStartUpload = async () => {
    const pendingItems = queue.filter((q) => q.status === 'queued' || q.status === 'error');
    if (pendingItems.length === 0) return;

    setIsUploading(true);
    let successCount = 0;

    for (const item of pendingItems) {
      try {
        await fileApi.uploadWithPresignedUrl(
          item.file,
          targetFolder || null,
          (stage, progress) => {
            setQueue((prev) =>
              prev.map((q) => (q.id === item.id ? { ...q, status: stage, progress, error: undefined } : q))
            );
          }
        );
        successCount += 1;
        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'done', progress: 100 } : q))
        );
      } catch (err) {
        const message = extractApiError(err, 'Upload failed.');
        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'error', error: message } : q))
        );
      }
    }

    setIsUploading(false);
    if (successCount > 0) {
      onUploaded(successCount);
    }
  };

  const pendingCount = queue.filter((q) => q.status === 'queued' || q.status === 'error').length;
  const allDone = queue.length > 0 && pendingCount === 0 && !isUploading;

  const stageLabel = (item: UploadQueueItem): string => {
    switch (item.status) {
      case 'queued':
        return 'Ready';
      case 'signing':
        return 'Signing URL...';
      case 'uploading':
        return `Uploading ${item.progress}%`;
      case 'verifying':
        return 'Verifying object...';
      case 'done':
        return 'Verified';
      case 'error':
        return item.error || 'Failed';
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Upload files"
      subtitle="Files are transferred via short-lived pre-signed URLs and verified before saving."
      size="lg"
    >
      <div className="space-y-5">
        {/* Destination folder selector */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
          <label
            htmlFor="upload-folder-select"
            className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5 shrink-0"
          >
            <Folder className="h-4 w-4 text-slate-400" />
            Destination
          </label>
          <select
            id="upload-folder-select"
            value={targetFolder}
            disabled={isUploading}
            onChange={(e) => setTargetFolder(e.target.value)}
            className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:outline-none"
          >
            <option value="">My Files (Root)</option>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </select>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => !isUploading && inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !isUploading) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-9 text-center transition-colors ${
            dragging
              ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
              : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 hover:border-slate-400 dark:hover:border-slate-600'
          }`}
        >
          <UploadCloud className="h-8 w-8 text-slate-400 dark:text-slate-500 mb-3" />
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Drop files here or click to browse
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Documents, images, video, audio, and archives up to 50 MB each
          </p>
          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {/* Queue list */}
        {queue.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800 max-h-64 overflow-y-auto">
            {queue.map((item) => (
              <div key={item.id} className="py-3 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {item.file.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {formatBytes(item.file.size)}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span
                        className={
                          item.status === 'done'
                            ? 'text-emerald-600 dark:text-emerald-400 font-sans'
                            : item.status === 'error'
                            ? 'text-red-600 dark:text-red-400 font-sans'
                            : 'font-sans'
                        }
                      >
                        {stageLabel(item)}
                      </span>
                    </p>
                  </div>
                  <div className="shrink-0">
                    {item.status === 'done' && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {item.status === 'error' && (
                      <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                    )}
                    {(item.status === 'signing' ||
                      item.status === 'uploading' ||
                      item.status === 'verifying') && (
                      <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-400" />
                    )}
                    {item.status === 'queued' && !isUploading && (
                      <button
                        type="button"
                        onClick={() => removeQueued(item.id)}
                        aria-label={`Remove ${item.file.name}`}
                        className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
                {(item.status === 'signing' ||
                  item.status === 'uploading' ||
                  item.status === 'verifying' ||
                  item.status === 'done') && (
                  <div className="h-1 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        item.status === 'done'
                          ? 'bg-emerald-600 dark:bg-emerald-400'
                          : 'bg-blue-600 dark:bg-blue-500'
                      }`}
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Footer actions */}
        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleClose}
            disabled={isUploading}
            className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {allDone ? 'Done' : 'Cancel'}
          </button>
          {!allDone && (
            <button
              type="button"
              onClick={handleStartUpload}
              disabled={pendingCount === 0 || isUploading}
              className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium transition-colors inline-flex items-center gap-2"
            >
              {isUploading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {isUploading
                  ? 'Uploading...'
                  : pendingCount > 1
                  ? `Upload ${pendingCount} files`
                  : 'Upload file'}
              </span>
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
