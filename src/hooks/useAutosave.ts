import { useEffect, useRef } from 'react';
import type { Puzzle } from '../engine/pipeline';
import { asPainted } from '../engine/realistic';
import { canvasToBlob, renderPuzzleCanvas } from '../render/thumbnail';
import { saveProgress, saveThumbnail, type ProjectMeta, type ProjectProgress } from '../storage/projects';

const SAVE_DEBOUNCE_MS = 400;
const THUMBNAIL_DEBOUNCE_MS = 1500;
export const GALLERY_THUMBNAIL_SIDE = 320;

/**
 * Persists progress shortly after every change and immediately when the page is
 * hidden or closed, so leaving the app at any moment keeps the work.
 */
export interface Autosave {
  /** Writes everything now, with optional meta changes, and resolves once it is stored. */
  saveNow(patch?: Partial<ProjectMeta>): Promise<void>;
}

export function useAutosave(meta: ProjectMeta, puzzle: Puzzle, progress: ProjectProgress, percent: number): Autosave {
  const latestRef = useRef({ meta, progress, percent });
  const dirtyRef = useRef(false);
  const thumbDirtyRef = useRef(false);
  const saveTimerRef = useRef(0);
  const thumbTimerRef = useRef(0);
  const lastSeenProgressRef = useRef(progress);
  latestRef.current = { meta, progress, percent };

  const flushSave = () => {
    window.clearTimeout(saveTimerRef.current);
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    const { meta: currentMeta, progress: currentProgress, percent: currentPercent } = latestRef.current;
    void saveProgress({ ...currentMeta, percent: currentPercent, updatedAt: Date.now() }, currentProgress);
  };

  const saveNow = async (patch?: Partial<ProjectMeta>) => {
    window.clearTimeout(saveTimerRef.current);
    dirtyRef.current = false;
    if (patch) latestRef.current = { ...latestRef.current, meta: { ...latestRef.current.meta, ...patch } };
    const { meta: currentMeta, progress: currentProgress, percent: currentPercent } = latestRef.current;
    await saveProgress({ ...currentMeta, percent: currentPercent, updatedAt: Date.now() }, currentProgress);
  };

  const flushThumbnail = () => {
    window.clearTimeout(thumbTimerRef.current);
    if (!thumbDirtyRef.current) return;
    thumbDirtyRef.current = false;
    const { filled, realistic } = latestRef.current.progress;
    const canvas = renderPuzzleCanvas(asPainted(puzzle, realistic), GALLERY_THUMBNAIL_SIDE, filled);
    void canvasToBlob(canvas).then((blob) => blob && saveThumbnail(meta.id, blob));
  };

  // A brand-new project has no gallery thumbnail yet.
  useEffect(() => {
    if (progress.fillOrder.length > 0) return;
    thumbDirtyRef.current = true;
    flushThumbnail();
  }, []);

  useEffect(() => {
    // Only real edits are saved. Effect re-runs on remount (React StrictMode, hot reload)
    // must never write the initial snapshot over newer stored progress.
    if (progress === lastSeenProgressRef.current) return;
    lastSeenProgressRef.current = progress;
    dirtyRef.current = true;
    thumbDirtyRef.current = true;
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(flushSave, SAVE_DEBOUNCE_MS);
    window.clearTimeout(thumbTimerRef.current);
    thumbTimerRef.current = window.setTimeout(flushThumbnail, THUMBNAIL_DEBOUNCE_MS);
  }, [progress]);

  useEffect(() => {
    const handleHide = () => {
      if (document.visibilityState === 'hidden') {
        flushSave();
        flushThumbnail();
      }
    };
    const handlePageHide = () => {
      flushSave();
      flushThumbnail();
    };
    document.addEventListener('visibilitychange', handleHide);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleHide);
      window.removeEventListener('pagehide', handlePageHide);
      flushSave();
      flushThumbnail();
    };
  }, []);

  return { saveNow };
}
