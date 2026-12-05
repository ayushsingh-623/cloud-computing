import React, { useCallback, useEffect, useState } from 'react';
import { Outlet, useOutletContext } from 'react-router-dom';
import { UploadCloud } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { dashboardApi } from '../../services/api';
import type { DashboardStats } from '../../types';
import { UploadModal } from '../modals/UploadModal';
import { TopBar } from '../navbar/TopBar';
import { Sidebar } from '../sidebar/Sidebar';

export interface WorkspaceOutletContext {
  stats: DashboardStats | null;
  refreshVersion: number;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  refreshWorkspace: () => Promise<void>;
  openUploadModal: (folderId?: string | null) => void;
  setActiveFolderId: (folderId: string | null) => void;
}

export function useWorkspace(): WorkspaceOutletContext {
  return useOutletContext<WorkspaceOutletContext>();
}

export function AppLayout() {
  const { user, refreshProfile } = useAuth();
  const { notify } = useToast();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFolderId, setUploadFolderId] = useState<string | null>(null);
  const [droppedFiles, setDroppedFiles] = useState<File[] | undefined>(undefined);
  const [dragDepth, setDragDepth] = useState(0);

  const loadStats = useCallback(async () => {
    if (!user) return;
    try {
      const data = await dashboardApi.getStats();
      setStats(data);
    } catch {
      // handled gracefully in subviews
    }
  }, [user]);

  useEffect(() => {
    loadStats();
  }, [loadStats, refreshVersion]);

  const refreshWorkspace = useCallback(async () => {
    setRefreshVersion((v) => v + 1);
    await Promise.all([loadStats(), refreshProfile().catch(() => undefined)]);
  }, [loadStats, refreshProfile]);

  const openUploadModal = useCallback(
    (folderId?: string | null) => {
      setDroppedFiles(undefined);
      setUploadFolderId(folderId !== undefined ? folderId : activeFolderId);
      setUploadOpen(true);
    },
    [activeFolderId]
  );

  const handleDragEnter = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    setDragDepth((d) => d + 1);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    setDragDepth((d) => Math.max(0, d - 1));
  };

  const handleDrop = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    setDragDepth(0);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setDroppedFiles(Array.from(e.dataTransfer.files));
      setUploadFolderId(activeFolderId);
      setUploadOpen(true);
    }
  };

  return (
    <div
      className="min-h-screen flex bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100"
      onDragEnter={handleDragEnter}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <Sidebar stats={stats} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          onOpenMobileMenu={() => setMobileOpen(true)}
          onOpenUpload={() => openUploadModal()}
          globalSearch={globalSearch}
          onGlobalSearchChange={setGlobalSearch}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-[1280px] w-full mx-auto">
          <Outlet
            context={{
              stats,
              refreshVersion,
              globalSearch,
              setGlobalSearch,
              refreshWorkspace,
              openUploadModal,
              setActiveFolderId,
            }}
          />
        </main>
      </div>

      {/* Global drag-and-drop overlay */}
      {dragDepth > 0 && !uploadOpen && (
        <div className="fixed inset-0 z-50 bg-blue-600/10 dark:bg-blue-500/15 backdrop-blur-[2px] flex items-center justify-center pointer-events-none p-6">
          <div className="rounded-xl border-2 border-dashed border-blue-600 dark:border-blue-400 bg-white dark:bg-slate-900 px-10 py-8 text-center shadow-2xl">
            <UploadCloud className="h-9 w-9 text-blue-600 dark:text-blue-400 mx-auto mb-3" />
            <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Drop files to upload to CloudVault
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Release to open the pre-signed upload queue
            </p>
          </div>
        </div>
      )}

      <UploadModal
        open={uploadOpen}
        onClose={() => {
          setUploadOpen(false);
          setDroppedFiles(undefined);
        }}
        defaultFolderId={uploadFolderId}
        initialFiles={droppedFiles}
        onUploaded={(count) => {
          notify(
            count === 1 ? '1 file uploaded and verified.' : `${count} files uploaded and verified.`,
            'success'
          );
          refreshWorkspace();
        }}
      />
    </div>
  );
}
