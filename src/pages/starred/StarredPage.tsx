import { FileBrowser } from '../../components/file/FileBrowser';

export function StarredPage() {
  return (
    <FileBrowser
      view="starred"
      heading="Starred"
      description="Important files pinned for fast access across your workspace."
    />
  );
}
