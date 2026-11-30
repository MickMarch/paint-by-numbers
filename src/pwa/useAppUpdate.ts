import { useEffect, useState } from 'react';

const SERVICE_WORKER_URL = './sw.js';
/** Installed apps can stay open for days; check for a new deploy at least this often. */
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;
/** Longer than the autosave debounce, so the latest stroke is stored before reloading. */
const RELOAD_DELAY_MS = 600;

/**
 * Registers the service worker (production only) and reports when a newer deploy has
 * taken over, so the user can reload at a moment of their choosing.
 */
export function useAppUpdate(): { updateReady: boolean; reload(): void } {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const container = navigator.serviceWorker;
    // No controller means this is the first install, not an update.
    const hadController = container.controller !== null;
    let registration: ServiceWorkerRegistration | null = null;

    const checkForUpdate = () => {
      void registration?.update().catch(() => undefined);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') checkForUpdate();
    };
    const handleControllerChange = () => {
      if (hadController) setUpdateReady(true);
    };

    container
      .register(SERVICE_WORKER_URL)
      .then((registered) => {
        registration = registered;
      })
      .catch(() => undefined);
    container.addEventListener('controllerchange', handleControllerChange);
    document.addEventListener('visibilitychange', handleVisibility);
    const interval = window.setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS);

    return () => {
      container.removeEventListener('controllerchange', handleControllerChange);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(interval);
    };
  }, []);

  return {
    updateReady,
    reload: () => window.setTimeout(() => window.location.reload(), RELOAD_DELAY_MS),
  };
}
