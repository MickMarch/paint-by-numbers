import { useEffect, useState } from 'react';
import type { PuzzleEngine } from '../engine/client';
import {
  DEFAULT_BLUR_RADIUS,
  DEFAULT_DIFFICULTY,
  DEFAULT_LOOK_PRESET,
  resolvePuzzleOptions,
  type TuningSettings,
} from '../engine/config';
import { loadSourceImage } from '../engine/image';
import { renderPuzzleCanvas } from '../render/thumbnail';

const OUTLINE_SIDE = 480;
const OUTLINE_MIME = 'image/png';
const OUTLINE_SETTINGS: TuningSettings = {
  colorCount: DEFAULT_DIFFICULTY.colorCount,
  detailLevel: DEFAULT_DIFFICULTY.detailLevel,
  blurRadius: DEFAULT_BLUR_RADIUS,
  ...DEFAULT_LOOK_PRESET.look,
};

/** Drawn once per photo and shared by every gallery visit. */
const outlineCache = new Map<string, Promise<string>>();

async function drawOutline(engine: PuzzleEngine, photoUrl: string): Promise<string> {
  const response = await fetch(photoUrl);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  const source = await loadSourceImage(await response.blob(), OUTLINE_SIDE);
  const { puzzle } = await engine.build(source, resolvePuzzleOptions(source.width, source.height, OUTLINE_SETTINGS));
  return renderPuzzleCanvas(puzzle, OUTLINE_SIDE, new Uint8Array(puzzle.regionCount)).toDataURL(OUTLINE_MIME);
}

/** Unpainted outlines of a photo as an image URL, or null until drawn or if it cannot be. */
export function useDailyOutline(engine: PuzzleEngine | null, photoUrl: string | null): string | null {
  const [outline, setOutline] = useState<string | null>(null);
  useEffect(() => {
    if (!engine || !photoUrl) return;
    let cancelled = false;
    let drawing = outlineCache.get(photoUrl);
    if (!drawing) {
      drawing = drawOutline(engine, photoUrl);
      drawing.catch(() => outlineCache.delete(photoUrl));
      outlineCache.set(photoUrl, drawing);
    }
    drawing.then(
      (url) => !cancelled && setOutline(url),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [engine, photoUrl]);
  return outline;
}
