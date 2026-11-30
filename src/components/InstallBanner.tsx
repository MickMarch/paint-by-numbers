import { useInstallPrompt } from '../pwa/useInstallPrompt';

/** Install offer where the browser supports it, Add to Home Screen steps on iOS. */
export function InstallBanner() {
  const install = useInstallPrompt();
  if (!install.mode) return null;

  return (
    <div className="install-banner">
      {install.mode === 'prompt' ? (
        <>
          <span>Install the app for quick access and safer storage.</span>
          <button type="button" className="button primary" onClick={() => void install.install()}>
            Install app
          </button>
        </>
      ) : (
        <span>
          Add to your Home Screen for safer storage: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
          Safari may clear data for sites you have not opened in a while.
        </span>
      )}
      <button type="button" className="link-button" onClick={install.dismiss}>
        Not now
      </button>
    </div>
  );
}
