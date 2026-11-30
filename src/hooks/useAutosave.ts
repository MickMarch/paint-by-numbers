import { useEffect, useRef } from 'react';
import type { Puzzle } from '../engine/pipeline';
import { canvasToBlob, renderPuzzleCanvas } from '../render/thumbnail';
import { saveProgress, saveThumbnail, type ProjectMeta, type ProjectProgress } from '../storage/projects';

const SAVE_DEBOUNCE_MS = 400;
const THUMBNAIL_DEBOUNCE_MS = 1500;
export const GALLERY_THUMBNAIL_SIDE = 320;

/**
 * Persists progress shortly after every change and immediately when the page is
 * hidden or closed, so leaving the app at any moment keeps the work.
 */
export function useAutosave(meta: ProjectMeta, puzzle: Puzzle, progress: ProjectProgress, percent: number): void {
  const latestRef = useRef({ meta, progress, percent });
  const dirtyRef = useRef(false);
  const thumbDirtyRef = useRef(false);
  const saveTimerRef = useRef(0);
  const thumbTimerRef = useRef(0);
  const firstRenderRef = useRef(true);
  latestRef.current = { meta, progress, percent };

  const flushSave = () => {
    window.clearTimeout(saveTimerRef.current);
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    const { meta: currentMeta, progress: currentProgress, percent: currentPercent } = latestRef.current;
    void saveProgress({ ...currentMeta, percent: currentPercent, updatedAt: Date.now() }, currentProgress);
  };

  const flushThumbnail = () => {
    window.clearTimeout(thumbTimerRef.current);
    if (!thumbDirtyRef.current) return;
    thumbDirtyRef.current = false;
    const canvas = renderPuzzleCanvas(puzzle, GALLERY_THUMBNAIL_SIDE, latestRef.current.progress.filled);
    void canvasToBlob(canvas).then((blob) => blob && saveThumbnail(meta.id, blob));
  };

  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      thumbDirtyRef.current = true;
      flushThumbnail();
      return;
    }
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
}
