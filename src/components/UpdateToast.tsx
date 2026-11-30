import { useAppUpdate } from '../pwa/useAppUpdate';

export function UpdateToast() {
  const { updateReady, reload } = useAppUpdate();
  if (!updateReady) return null;
  return (
    <div className="update-toast" role="status">
      <span>A new version is ready.</span>
      <button type="button" className="button primary" onClick={reload}>
        Reload
      </button>
    </div>
  );
}
