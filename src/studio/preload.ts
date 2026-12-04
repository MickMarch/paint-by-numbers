import { finishedArtUrl } from './artImage';

/** Gives the gallery time to settle before warming up the showcase. */
const IDLE_FALLBACK_MS = 1500;
const IDLE_TIMEOUT_MS = 4000;

function whenIdle(task: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(task, { timeout: IDLE_TIMEOUT_MS });
    return () => window.cancelIdleCallback(handle);
  }
  const handle = window.setTimeout(task, IDLE_FALLBACK_MS);
  return () => window.clearTimeout(handle);
}

/**
 * While the gallery is idle, loads the 3D showcase code, its textures and the first finished
 * picture, so My art opens without a wait. Returns a cancel function.
 */
export function preloadShowcase(firstFinishedId: string | undefined): () => void {
  return whenIdle(() => {
    void import('./scene3d').then(({ preloadDecor }) => preloadDecor()).catch(() => undefined);
    void import('./signature').then(({ loadCrayonFont }) => loadCrayonFont()).catch(() => undefined);
    if (firstFinishedId) void finishedArtUrl(firstFinishedId);
  });
}
