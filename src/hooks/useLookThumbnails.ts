import { useEffect, useState } from 'react';
import type { PuzzleEngine } from '../engine/client';
import { LOOK_PRESETS, resolvePuzzleOptions, type TuningSettings } from '../engine/config';
import type { SourceImage } from '../engine/image';
import { renderPuzzleThumbnail } from '../render/thumbnail';

const THUMBNAIL_DEBOUNCE_MS = 400;

/**
 * Renders every Look preset on a small copy of the photo, so users can choose by
 * seeing results instead of names. Only difficulty-related settings trigger a refresh.
 */
export function useLookThumbnails(
  engine: PuzzleEngine | null,
  source: SourceImage | null,
  settings: TuningSettings,
): Record<string, string> {
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const { kind, beadShortSide, material, leadStep, colorCount, detailLevel, blurRadius } = settings;

  useEffect(() => {
    setThumbnails({});
  }, [source]);

  useEffect(() => {
    if (!engine || !source) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      for (const preset of LOOK_PRESETS) {
        const tuning: TuningSettings = {
          kind,
          beadShortSide,
          material,
          leadStep,
          colorCount,
          detailLevel,
          blurRadius,
          ...preset.look,
        };
        try {
          const { puzzle } = await engine.build(source, resolvePuzzleOptions(source.width, source.height, tuning));
          if (cancelled) return;
          const url = renderPuzzleThumbnail(puzzle);
          setThumbnails((current) => ({ ...current, [preset.id]: url }));
        } catch {
          if (cancelled) return;
        }
      }
    }, THUMBNAIL_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [engine, source, kind, beadShortSide, material, leadStep, colorCount, detailLevel, blurRadius]);

  return thumbnails;
}
