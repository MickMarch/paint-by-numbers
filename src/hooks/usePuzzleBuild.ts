import { useEffect, useRef, useState } from 'react';
import type { BuildResult, PuzzleEngine } from '../engine/client';
import { resolvePuzzleOptions, type TuningSettings } from '../engine/config';
import type { SourceImage } from '../engine/image';

const REBUILD_DEBOUNCE_MS = 250;

export interface PuzzleBuildState {
  result: BuildResult | null;
  busy: boolean;
  error: string | null;
}

/** Rebuilds the puzzle whenever the source or settings change, ignoring stale results. */
export function usePuzzleBuild(
  engine: PuzzleEngine | null,
  source: SourceImage | null,
  settings: TuningSettings,
): PuzzleBuildState {
  const requestRef = useRef(0);
  const [result, setResult] = useState<BuildResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!source) {
      requestRef.current++;
      setResult(null);
      setBusy(false);
      return;
    }
    if (!engine) return;
    const timer = window.setTimeout(() => {
      const token = ++requestRef.current;
      setBusy(true);
      engine
        .build(source, resolvePuzzleOptions(source.width, source.height, settings))
        .then((built) => {
          if (token !== requestRef.current) return;
          setResult(built);
          setError(null);
        })
        .catch((err: unknown) => token === requestRef.current && setError(String(err)))
        .finally(() => token === requestRef.current && setBusy(false));
    }, REBUILD_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [engine, source, settings]);

  return { result, busy, error };
}
