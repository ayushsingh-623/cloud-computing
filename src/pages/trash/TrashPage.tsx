import { FileBrowser } from '../../components/file/FileBrowser';

export function TrashPage() {
  return (
    <FileBrowser
      view="trash"
      heading="Trash"
      description="Restore accidentally removed files or delete objects permanently to reclaim storage."
    />
  );
}
