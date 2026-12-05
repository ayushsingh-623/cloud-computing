import type { FileCategory, ShareStatus } from '../types';

export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  const val = bytes / Math.pow(k, i);
  return `${i === 0 ? Math.round(val) : val.toFixed(dm)} ${units[i]}`;
}

export function formatDate(iso: string, useIst = true): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(useIst ? { timeZone: 'Asia/Kolkata' } : {}),
  }).format(date);
}

export function formatDateTime(iso: string, useIst = true): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const formatted = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    ...(useIst ? { timeZone: 'Asia/Kolkata' } : {}),
  }).format(date);
  return useIst ? `${formatted} IST` : formatted;
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(diffMs)) return '—';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(iso);
}

export function formatExpiry(iso: string): string {
  const target = new Date(iso).getTime();
  const diffMs = target - Date.now();
  if (Number.isNaN(diffMs)) return '—';
  if (diffMs <= 0) return 'Expired';
  const hours = Math.floor(diffMs / 3600000);
  if (hours < 1) {
    const mins = Math.max(1, Math.floor(diffMs / 60000));
    return `Expires in ${mins}m`;
  }
  if (hours < 24) return `Expires in ${hours}h`;
  const days = Math.ceil(hours / 24);
  return `Expires in ${days}d`;
}

export const CATEGORY_META: Record<
  FileCategory,
  { label: string; plural: string; barClass: string; textClass: string }
> = {
  document: {
    label: 'Document',
    plural: 'Documents',
    barClass: 'bg-blue-600 dark:bg-blue-500',
    textClass: 'text-blue-600 dark:text-blue-400',
  },
  image: {
    label: 'Image',
    plural: 'Images',
    barClass: 'bg-teal-600 dark:bg-teal-400',
    textClass: 'text-teal-600 dark:text-teal-400',
  },
  video: {
    label: 'Video',
    plural: 'Videos',
    barClass: 'bg-indigo-600 dark:bg-indigo-400',
    textClass: 'text-indigo-600 dark:text-indigo-400',
  },
  audio: {
    label: 'Audio',
    plural: 'Audio',
    barClass: 'bg-amber-600 dark:bg-amber-400',
    textClass: 'text-amber-600 dark:text-amber-400',
  },
  other: {
    label: 'Other',
    plural: 'Other files',
    barClass: 'bg-slate-500 dark:bg-slate-400',
    textClass: 'text-slate-600 dark:text-slate-400',
  },
};

export const SHARE_STATUS_META: Record<ShareStatus, { label: string; textClass: string }> = {
  active: { label: 'Active', textClass: 'text-emerald-700 dark:text-emerald-400' },
  expired: { label: 'Expired', textClass: 'text-amber-700 dark:text-amber-400' },
  revoked: { label: 'Revoked', textClass: 'text-red-700 dark:text-red-400' },
  limit_reached: { label: 'Limit reached', textClass: 'text-amber-700 dark:text-amber-400' },
};

export function isSafeHttpOrRelativeUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/api/storage/download/') || url.startsWith('/src/assets/')) {
    return true;
  }
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function triggerSafeDownload(url: string, fileName: string): void {
  if (!isSafeHttpOrRelativeUrl(url)) {
    throw new Error('Blocked unsafe download URL.');
  }
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
