import { useSearchParams } from 'react-router-dom';
import { FileBrowser } from '../../components/file/FileBrowser';
import type { FileCategory } from '../../types';

const VALID_CATEGORIES = new Set<FileCategory>(['document', 'image', 'video', 'audio', 'other']);

export function MyFilesPage() {
  const [params] = useSearchParams();
  const rawCat = params.get('category') as FileCategory | null;
  const initialCategory: FileCategory | 'all' =
    rawCat && VALID_CATEGORIES.has(rawCat) ? rawCat : 'all';

  return (
    <FileBrowser
      view="all"
      heading="My Files"
      description="Organize folders, preview media, download via signed URLs, and manage file sharing."
      initialCategory={initialCategory}
    />
  );
}
