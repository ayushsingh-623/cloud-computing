import { FileBrowser } from '../../components/file/FileBrowser';

export function RecentPage() {
  return (
    <FileBrowser
      view="recent"
      heading="Recent"
      description="Files you uploaded, previewed, or downloaded most recently."
    />
  );
}
