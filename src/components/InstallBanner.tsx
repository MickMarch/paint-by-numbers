import { useInstallPrompt } from '../pwa/useInstallPrompt';

interface InstallBannerProps {
  /** True when paintings already exist in this browser. */
  hasProjects?: boolean;
  onBackup?(): void;
}

/** Install offer where the browser supports it, Add to Home Screen steps on iOS. */
export function InstallBanner({ hasProjects = false, onBackup }: InstallBannerProps) {
  const install = useInstallPrompt();
  if (!install.mode) return null;

  if (install.mode === 'prompt') {
    return (
      <div className="install-banner">
        <span>Install the app for quick access and safer storage.</span>
        <button type="button" className="button primary" onClick={() => void install.install()}>
          Install app
        </button>
        <button type="button" className="link-button" onClick={install.dismiss}>
          Not now
        </button>
      </div>
    );
  }

  // iOS keeps Home Screen app storage separate from Safari, so existing paintings need a backup to move.
  return (
    <div className="install-banner">
      <span>
        Add to your Home Screen for safer storage: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
        Safari may clear data for sites you have not opened in a while.
        <span className="migration-note">
          Already on your Home Screen? Open it from there. Adding it again makes a second, empty copy.
        </span>
        {hasProjects && (
          <span className="migration-note">
            Your paintings here will not appear in the Home Screen app on their own. Tap <strong>Back up</strong> first,
            then open the app and choose <strong>Restore from a backup file</strong>.
          </span>
        )}
      </span>
      {hasProjects && onBackup && (
        <button type="button" className="button primary" onClick={onBackup}>
          Back up first
        </button>
      )}
      <button type="button" className="link-button" onClick={install.dismiss}>
        Not now
      </button>
    </div>
  );
}
