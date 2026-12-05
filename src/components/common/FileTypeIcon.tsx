import {
  File,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
} from 'lucide-react';
import type { FileCategory } from '../../types';

interface FileTypeIconProps {
  category: FileCategory | 'folder';
  fileName?: string;
  className?: string;
}

export function FileTypeIcon({ category, fileName = '', className = 'h-4 w-4' }: FileTypeIconProps) {
  const lower = fileName.toLowerCase();

  if (category === 'folder') {
    return <Folder className={`${className} text-slate-600 dark:text-slate-300`} />;
  }
  if (category === 'image') {
    return <FileImage className={`${className} text-teal-600 dark:text-teal-400`} />;
  }
  if (category === 'video') {
    return <FileVideo className={`${className} text-indigo-600 dark:text-indigo-400`} />;
  }
  if (category === 'audio') {
    return <FileAudio className={`${className} text-amber-600 dark:text-amber-400`} />;
  }
  if (lower.endsWith('.csv') || lower.endsWith('.xls') || lower.endsWith('.xlsx')) {
    return <FileSpreadsheet className={`${className} text-emerald-600 dark:text-emerald-400`} />;
  }
  if (lower.endsWith('.json') || lower.endsWith('.yaml') || lower.endsWith('.yml') || lower.endsWith('.xml')) {
    return <FileCode2 className={`${className} text-blue-600 dark:text-blue-400`} />;
  }
  if (lower.endsWith('.zip') || lower.endsWith('.gz') || lower.endsWith('.tar') || lower.endsWith('.7z')) {
    return <FileArchive className={`${className} text-slate-500 dark:text-slate-400`} />;
  }
  if (category === 'document') {
    return <FileText className={`${className} text-blue-600 dark:text-blue-400`} />;
  }
  return <File className={`${className} text-slate-500 dark:text-slate-400`} />;
}
