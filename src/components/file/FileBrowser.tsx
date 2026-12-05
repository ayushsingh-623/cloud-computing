import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownUp,
  ChevronRight,
  Download,
  Eye,
  FolderInput,
  FolderPlus,
  LayoutGrid,
  Link2,
  List,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { extractApiError, fileApi, folderApi } from '../../services/api';
import type { BreadcrumbItem, FileCategory, FileItem, FolderItem } from '../../types';
import { CATEGORY_META, formatBytes, formatDate, triggerSafeDownload } from '../../utils/format';
import { FileTypeIcon } from '../common/FileTypeIcon';
import { useWorkspace } from '../layout/AppLayout';
import { ConfirmModal, MoveModal, TextPromptModal } from '../modals/ActionModals';
import { PreviewModal } from '../modals/PreviewModal';
import { ShareModal } from '../modals/ShareModal';

interface FileBrowserProps {
  view: 'all' | 'recent' | 'starred' | 'trash';
  heading: string;
  description: string;
  initialCategory?: FileCategory | 'all';
}

const CATEGORY_TABS: Array<{ value: FileCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'document', label: 'Documents' },
  { value: 'image', label: 'Images' },
  { value: 'video', label: 'Videos' },
  { value: 'audio', label: 'Audio' },
  { value: 'other', label: 'Other' },
];

export function FileBrowser({
  view,
  heading,
  description,
  initialCategory = 'all',
}: FileBrowserProps) {
  const { notify } = useToast();
  const {
    refreshVersion,
    refreshWorkspace,
    globalSearch,
    setGlobalSearch,
    openUploadModal,
    setActiveFolderId,
  } = useWorkspace();

  const [folderId, setFolderId] = useState<string | null>(null);
  const [category, setCategory] = useState<FileCategory | 'all'>(initialCategory);
  const [dateRange, setDateRange] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [sortBy, setSortBy] = useState<'date' | 'name' | 'size'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [layout, setLayout] = useState<'list' | 'grid'>('list');

  const [files, setFiles] = useState<FileItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [allFolders, setAllFolders] = useState<FolderItem[]>([]);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([{ id: null, name: 'My Files' }]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active menu & modals
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [shareFile, setShareFile] = useState<FileItem | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ kind: 'file' | 'folder'; id: string; name: string } | null>(null);
  const [moveTarget, setMoveTarget] = useState<FileItem | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    run: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    setActiveFolderId(view === 'all' ? folderId : null);
    return () => setActiveFolderId(null);
  }, [view, folderId, setActiveFolderId]);

  useEffect(() => {
    const closeMenu = () => setOpenMenuId(null);
    if (openMenuId) {
      window.addEventListener('click', closeMenu);
      return () => window.removeEventListener('click', closeMenu);
    }
  }, [openMenuId]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [result, folderList] = await Promise.all([
        fileApi.list({
          view,
          folder: view === 'all' ? folderId : undefined,
          search: globalSearch.trim() || undefined,
          category,
          dateRange,
          sortBy,
          sortOrder,
        }),
        view !== 'trash' ? folderApi.listAll() : Promise.resolve([]),
      ]);
      setFiles(result.files);
      setFolders(result.folders);
      setBreadcrumbs(result.breadcrumbs);
      setAllFolders(folderList);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load files.'));
    } finally {
      setLoading(false);
    }
  }, [view, folderId, globalSearch, category, dateRange, sortBy, sortOrder]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshVersion]);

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
      setFiles((prev) =>
        view === 'starred' && !updated.isStarred
          ? prev.filter((f) => f.id !== file.id)
          : prev.map((f) => (f.id === file.id ? updated : f))
      );
      if (previewFile?.id === file.id) setPreviewFile(updated);
      refreshWorkspace();
    } catch (err) {
      notify(extractApiError(err, 'Could not update star.'), 'error');
    }
  };

  const handleSoftDelete = async (file: FileItem) => {
    try {
      await fileApi.softDelete(file.id);
      notify(`Moved "${file.originalName}" to Trash.`, 'info');
      refreshWorkspace();
    } catch (err) {
      notify(extractApiError(err, 'Could not move file to Trash.'), 'error');
    }
  };

  const handleRestore = async (file: FileItem) => {
    try {
      await fileApi.restore(file.id);
      notify(`Restored "${file.originalName}".`, 'success');
      refreshWorkspace();
    } catch (err) {
      notify(extractApiError(err, 'Could not restore file.'), 'error');
    }
  };

  const handlePermanentDelete = (file: FileItem) => {
    setConfirmAction({
      title: 'Delete file permanently?',
      message: `"${file.originalName}" (${formatBytes(file.fileSize)}) and its stored object will be permanently removed. Any active share links will stop working.`,
      confirmLabel: 'Delete permanently',
      destructive: true,
      run: async () => {
        try {
          await fileApi.permanentDelete(file.id);
          notify('File permanently deleted and storage reclaimed.', 'success');
          refreshWorkspace();
        } catch (err) {
          notify(extractApiError(err, 'Could not delete file.'), 'error');
        }
      },
    });
  };

  const handleEmptyTrash = () => {
    setConfirmAction({
      title: 'Empty Trash?',
      message: `All ${files.length} trashed item${files.length === 1 ? '' : 's'} will be permanently deleted from object storage. This cannot be undone.`,
      confirmLabel: 'Empty Trash',
      destructive: true,
      run: async () => {
        try {
          const res = await fileApi.emptyTrash();
          notify(
            `Removed ${res.deletedCount} file${res.deletedCount === 1 ? '' : 's'} (${formatBytes(res.reclaimedBytes)} reclaimed).`,
            'success'
          );
          refreshWorkspace();
        } catch (err) {
          notify(extractApiError(err, 'Could not empty Trash.'), 'error');
        }
      },
    });
  };

  const handleDeleteFolder = (folder: FolderItem) => {
    setConfirmAction({
      title: `Remove "${folder.name}"?`,
      message:
        'The folder will be removed and any files inside will be safely moved to Trash so you can restore them if needed.',
      confirmLabel: 'Remove folder',
      destructive: true,
      run: async () => {
        try {
          const res = await folderApi.remove(folder.id);
          notify(
            res.movedFilesToTrash > 0
              ? `Folder removed. ${res.movedFilesToTrash} file${res.movedFilesToTrash === 1 ? '' : 's'} moved to Trash.`
              : 'Folder removed.',
            'info'
          );
          refreshWorkspace();
        } catch (err) {
          notify(extractApiError(err, 'Could not remove folder.'), 'error');
        }
      },
    });
  };

  const toggleSort = (col: 'name' | 'size' | 'date') => {
    if (sortBy === col) {
      setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortOrder(col === 'name' ? 'asc' : 'desc');
    }
  };

  const hasFilters = Boolean(globalSearch.trim()) || category !== 'all' || dateRange !== 'all';

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          {view === 'all' && breadcrumbs.length > 1 ? (
            <nav aria-label="Folder breadcrumb" className="flex items-center flex-wrap gap-1 text-sm mb-1">
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <span key={crumb.id ?? 'root'} className="inline-flex items-center gap-1">
                    {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
                    {isLast ? (
                      <span className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                        {crumb.name}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setFolderId(crumb.id)}
                        className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                      >
                        {crumb.name}
                      </button>
                    )}
                  </span>
                );
              })}
            </nav>
          ) : (
            <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {heading}
            </h2>
          )}
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{description}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {view === 'all' && (
            <button
              type="button"
              onClick={() => setNewFolderOpen(true)}
              className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <FolderPlus className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <span>New folder</span>
            </button>
          )}
          {view === 'trash' && files.length > 0 && (
            <button
              type="button"
              onClick={handleEmptyTrash}
              className="h-9 px-3.5 rounded-lg border border-red-200 dark:border-red-900/70 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-4 w-4" />
              <span>Empty Trash</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile search input */}
      <div className="sm:hidden relative">
        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={globalSearch}
          onChange={(e) => setGlobalSearch(e.target.value)}
          placeholder="Search files..."
          aria-label="Search files"
          className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
        />
      </div>

      {/* Filter & sort toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-1">
        {/* Interactive segmented category filter */}
        <div
          role="tablist"
          aria-label="Filter by file category"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-x-auto max-w-full"
        >
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(tab.value)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Date filter, Sort control, View toggle */}
        <div className="flex items-center gap-2 flex-wrap">
          <select
            aria-label="Filter by upload date"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as 'all' | 'today' | '7d' | '30d')}
            className="h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 focus:border-blue-500 focus:outline-none"
          >
            <option value="all">Any time</option>
            <option value="today">Past 24 hours</option>
            <option value="7d">Past 7 days</option>
            <option value="30d">Past 30 days</option>
          </select>

          <select
            aria-label="Sort files by"
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [col, ord] = e.target.value.split(':') as ['date' | 'name' | 'size', 'asc' | 'desc'];
              setSortBy(col);
              setSortOrder(ord);
            }}
            className="h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 focus:border-blue-500 focus:outline-none"
          >
            <option value="date:desc">Newest first</option>
            <option value="date:asc">Oldest first</option>
            <option value="name:asc">Name (A–Z)</option>
            <option value="name:desc">Name (Z–A)</option>
            <option value="size:desc">Largest first</option>
            <option value="size:asc">Smallest first</option>
          </select>

          {view !== 'trash' && (
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5">
              <button
                type="button"
                onClick={() => setLayout('list')}
                aria-label="List view"
                aria-pressed={layout === 'list'}
                className={`h-7 w-7 inline-flex items-center justify-center rounded-md transition-colors ${
                  layout === 'list'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setLayout('grid')}
                aria-label="Grid view"
                aria-pressed={layout === 'grid'}
                className={`h-7 w-7 inline-flex items-center justify-center rounded-md transition-colors ${
                  layout === 'grid'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Trash notice */}
      {view === 'trash' && files.length > 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Soft-deleted objects remain retained in storage until you delete them permanently. Restoring returns a file to its original folder.
        </p>
      )}

      {/* Error state */}
      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 p-5 flex items-center justify-between gap-4">
          <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
          <button
            type="button"
            onClick={loadData}
            className="text-xs font-medium text-red-700 dark:text-red-300 underline whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && !error && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-12 px-4 flex items-center justify-between gap-4 animate-pulse">
              <div className="flex items-center gap-3 flex-1">
                <div className="h-4 w-4 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-3.5 w-48 max-w-[60%] rounded bg-slate-200 dark:bg-slate-800" />
              </div>
              <div className="h-3 w-16 rounded bg-slate-200 dark:bg-slate-800 hidden sm:block" />
              <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800 hidden md:block" />
            </div>
          ))}
        </div>
      )}

      {/* Folders strip (shown in My Files view when present) */}
      {!loading && !error && view === 'all' && folders.length > 0 && (
        <section aria-label="Folders" className="space-y-2.5">
          <h3 className="text-xs font-medium text-slate-500 dark:text-slate-400">Folders</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {folders.map((folder) => (
              <div
                key={folder.id}
                className="group relative flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-3.5 py-2.5 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setFolderId(folder.id)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                >
                  <FileTypeIcon category="folder" className="h-4 w-4 shrink-0" />
                  <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {folder.name}
                  </span>
                </button>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                  <button
                    type="button"
                    onClick={() => setRenameTarget({ kind: 'folder', id: folder.id, name: folder.name })}
                    title="Rename folder"
                    aria-label={`Rename ${folder.name}`}
                    className="p-1.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteFolder(folder)}
                    title="Remove folder"
                    aria-label={`Remove ${folder.name}`}
                    className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Empty state */}
      {!loading && !error && files.length === 0 && (view !== 'all' || folders.length === 0) && (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-800 py-16 px-6 text-center space-y-3">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {hasFilters
              ? 'No matching files found'
              : view === 'trash'
              ? 'Trash is empty'
              : view === 'starred'
              ? 'No starred files yet'
              : view === 'recent'
              ? 'No recent file activity'
              : 'This folder is empty'}
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {hasFilters
              ? 'Try clearing your search term or switching category and date filters.'
              : view === 'trash'
              ? 'Files you delete are held here safely until you restore or permanently remove them.'
              : view === 'starred'
              ? 'Mark important files with a star for immediate access from this view.'
              : 'Upload files via pre-signed URL or drag and drop them anywhere on this page.'}
          </p>
          <div className="pt-2 flex items-center justify-center gap-2.5">
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setGlobalSearch('');
                  setCategory('all');
                  setDateRange('all');
                }}
                className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Reset filters
              </button>
            ) : (
              view === 'all' && (
                <button
                  type="button"
                  onClick={() => openUploadModal(folderId)}
                  className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
                >
                  <Upload className="h-4 w-4" />
                  <span>Upload first file</span>
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* Files: List Table View */}
      {!loading && !error && files.length > 0 && (layout === 'list' || view === 'trash') && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-visible">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-4 pr-3 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                    >
                      <span>Name</span>
                      {sortBy === 'name' && <ArrowDownUp className="h-3 w-3" />}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 font-medium hidden md:table-cell">Type</th>
                  <th className="py-2.5 px-3 font-medium text-right hidden sm:table-cell">
                    <button
                      type="button"
                      onClick={() => toggleSort('size')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 ml-auto"
                    >
                      <span>Size</span>
                      {sortBy === 'size' && <ArrowDownUp className="h-3 w-3" />}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 font-medium text-right hidden lg:table-cell">
                    <button
                      type="button"
                      onClick={() => toggleSort('date')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 ml-auto"
                    >
                      <span>{view === 'trash' ? 'Deleted' : 'Modified'}</span>
                      {sortBy === 'date' && <ArrowDownUp className="h-3 w-3" />}
                    </button>
                  </th>
                  <th className="py-2.5 pl-3 pr-4 font-medium text-right w-28">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {files.map((file) => (
                  <tr
                    key={file.id}
                    className="group hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 pl-4 pr-3 max-w-[340px]">
                      <div className="flex items-center gap-3 min-w-0">
                        <FileTypeIcon
                          category={file.fileCategory}
                          fileName={file.originalName}
                          className="h-4 w-4 shrink-0"
                        />
                        <div className="min-w-0">
                          {view === 'trash' ? (
                            <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {file.originalName}
                            </p>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPreviewFile(file)}
                              className="font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 truncate block max-w-full text-left transition-colors"
                            >
                              {file.originalName}
                            </button>
                          )}
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate sm:hidden font-mono tabular-nums mt-0.5">
                            {CATEGORY_META[file.fileCategory].label} · {formatBytes(file.fileSize)}
                          </p>
                          {file.activeShareCount > 0 && view !== 'trash' && (
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 hidden sm:block">
                              Shared{file.folderName ? ` · ${file.folderName}` : ''}
                            </p>
                          )}
                          {file.activeShareCount === 0 && file.folderName && view !== 'all' && (
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 hidden sm:block">
                              {file.folderName}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500 dark:text-slate-400 hidden md:table-cell whitespace-nowrap">
                      {CATEGORY_META[file.fileCategory].label}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell whitespace-nowrap">
                      {formatBytes(file.fileSize)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 hidden lg:table-cell whitespace-nowrap">
                      {formatDate(view === 'trash' && file.deletedAt ? file.deletedAt : file.updatedAt)}
                    </td>
                    <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">
                      {view === 'trash' ? (
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleRestore(file)}
                            title="Restore file"
                            className="px-2.5 py-1.5 rounded-md text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Restore</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePermanentDelete(file)}
                            title="Delete permanently"
                            aria-label={`Permanently delete ${file.originalName}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center justify-end gap-0.5 relative">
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
                            title="Share link"
                            aria-label={`Share ${file.originalName}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-colors hidden sm:inline-flex"
                          >
                            <Link2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(file)}
                            title="Download"
                            aria-label={`Download ${file.originalName}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-colors hidden sm:inline-flex"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuId(openMenuId === file.id ? null : file.id);
                            }}
                            aria-label={`More actions for ${file.originalName}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>

                          {openMenuId === file.id && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-0 top-9 z-30 w-44 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-1 shadow-xl text-left text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setPreviewFile(file);
                                }}
                                className="w-full px-3 py-2 flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                              >
                                <Eye className="h-3.5 w-3.5 text-slate-400" />
                                <span>Preview</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  handleDownload(file);
                                }}
                                className="w-full px-3 py-2 flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                              >
                                <Download className="h-3.5 w-3.5 text-slate-400" />
                                <span>Download</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setShareFile(file);
                                }}
                                className="w-full px-3 py-2 flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                              >
                                <Link2 className="h-3.5 w-3.5 text-slate-400" />
                                <span>Share link</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setRenameTarget({ kind: 'file', id: file.id, name: file.originalName });
                                }}
                                className="w-full px-3 py-2 flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                              >
                                <Pencil className="h-3.5 w-3.5 text-slate-400" />
                                <span>Rename</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setMoveTarget(file);
                                }}
                                className="w-full px-3 py-2 flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                              >
                                <FolderInput className="h-3.5 w-3.5 text-slate-400" />
                                <span>Move to folder</span>
                              </button>
                              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  handleSoftDelete(file);
                                }}
                                className="w-full px-3 py-2 flex items-center gap-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Move to Trash</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Files: Visual Grid View */}
      {!loading && !error && files.length > 0 && layout === 'grid' && view !== 'trash' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {files.map((file) => (
            <div
              key={file.id}
              className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex flex-col"
            >
              <button
                type="button"
                onClick={() => setPreviewFile(file)}
                className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-900 flex items-center justify-center overflow-hidden border-b border-slate-100 dark:border-slate-800"
              >
                {file.thumbnailUrl ? (
                  <img
                    src={file.thumbnailUrl}
                    alt={file.originalName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                ) : (
                  <FileTypeIcon
                    category={file.fileCategory}
                    fileName={file.originalName}
                    className="h-9 w-9"
                  />
                )}
              </button>
              <div className="p-3.5 flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setPreviewFile(file)}
                    className="text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 truncate block max-w-full text-left"
                  >
                    {file.originalName}
                  </button>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums truncate">
                    {formatBytes(file.fileSize)}
                    <span className="mx-1.5 font-sans" aria-hidden="true">·</span>
                    <span className="font-sans">{formatDate(file.updatedAt)}</span>
                  </p>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleStar(file)}
                    aria-label={file.isStarred ? 'Unstar' : 'Star'}
                    className={`p-1 rounded ${
                      file.isStarred ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'
                    }`}
                  >
                    <Star className={`h-3.5 w-3.5 ${file.isStarred ? 'fill-amber-400' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareFile(file)}
                    aria-label={`Share ${file.originalName}`}
                    className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(file)}
                    aria-label={`Download ${file.originalName}`}
                    className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modals */}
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

      <TextPromptModal
        open={newFolderOpen}
        onClose={() => setNewFolderOpen(false)}
        title="New folder"
        label="Folder name"
        placeholder="e.g. Client Deliverables"
        submitLabel="Create folder"
        onSubmit={async (name) => {
          try {
            await folderApi.create(name, folderId);
            notify(`Folder "${name}" created.`, 'success');
            refreshWorkspace();
          } catch (err) {
            notify(extractApiError(err, 'Could not create folder.'), 'error');
            throw err;
          }
        }}
      />

      <TextPromptModal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title={renameTarget?.kind === 'folder' ? 'Rename folder' : 'Rename file'}
        label="New name"
        initialValue={renameTarget?.name || ''}
        submitLabel="Save name"
        onSubmit={async (name) => {
          if (!renameTarget) return;
          try {
            if (renameTarget.kind === 'folder') {
              await folderApi.rename(renameTarget.id, name);
            } else {
              await fileApi.rename(renameTarget.id, name);
            }
            notify('Renamed successfully.', 'success');
            refreshWorkspace();
          } catch (err) {
            notify(extractApiError(err, 'Rename failed.'), 'error');
            throw err;
          }
        }}
      />

      <MoveModal
        open={Boolean(moveTarget)}
        onClose={() => setMoveTarget(null)}
        fileName={moveTarget?.originalName || ''}
        currentFolderId={moveTarget?.folder ?? null}
        folders={allFolders}
        onMove={async (targetFolderId) => {
          if (!moveTarget) return;
          try {
            await fileApi.move(moveTarget.id, targetFolderId);
            notify('File moved.', 'success');
            refreshWorkspace();
          } catch (err) {
            notify(extractApiError(err, 'Move failed.'), 'error');
            throw err;
          }
        }}
      />

      <ConfirmModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={confirmAction?.title || ''}
        message={confirmAction?.message || ''}
        confirmLabel={confirmAction?.confirmLabel || 'Confirm'}
        destructive={confirmAction?.destructive}
        onConfirm={async () => {
          if (confirmAction) await confirmAction.run();
        }}
      />
    </div>
  );
}
