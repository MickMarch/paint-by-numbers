import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Palette } from './components/Palette';
import { PuzzleView } from './components/PuzzleView';
import { PuzzleEngine, type BuildResult } from './engine/client';
import {
  BLUR_RADIUS_MAX,
  COLOR_COUNT_MAX,
  COLOR_COUNT_MIN,
  DEFAULT_BLUR_RADIUS,
  DEFAULT_COLOR_COUNT,
  DEFAULT_CONTRAST_STEP,
  DEFAULT_DETAIL_LEVEL,
  DEFAULT_VIBRANCE_STEP,
  DEFAULT_WORKING_RESOLUTION,
  DETAIL_MIN_AREA_PER_MEGAPIXEL,
  ENHANCE_STEPS,
  WORKING_RESOLUTIONS,
  resolvePuzzleOptions,
  type TuningSettings,
} from './engine/config';
import { loadSourceImage, type SourceImage } from './engine/image';
import type { ViewMode } from './render/raster';

const REBUILD_DEBOUNCE_MS = 250;
/** Regions with a smaller inscribed radius need heavy zoom before their number shows. */
const TINY_LABEL_RADIUS_PX = 3;
const VIEW_MODES: { value: ViewMode; label: string }[] = [
  { value: 'puzzle', label: 'Puzzle' },
  { value: 'preview', label: 'Preview' },
  { value: 'original', label: 'Original' },
];

export default function App() {
  const engineRef = useRef<PuzzleEngine | null>(null);
  const requestRef = useRef(0);
  const [file, setFile] = useState<File | null>(null);
  const [resolution, setResolution] = useState(DEFAULT_WORKING_RESOLUTION);
  const [settings, setSettings] = useState<TuningSettings>({
    colorCount: DEFAULT_COLOR_COUNT,
    detailLevel: DEFAULT_DETAIL_LEVEL,
    blurRadius: DEFAULT_BLUR_RADIUS,
    contrastStep: DEFAULT_CONTRAST_STEP,
    vibranceStep: DEFAULT_VIBRANCE_STEP,
  });
  const updateSetting = (key: keyof TuningSettings) => (event: ChangeEvent<HTMLInputElement>) =>
    setSettings((current) => ({ ...current, [key]: Number(event.target.value) }));
  const [source, setSource] = useState<SourceImage | null>(null);
  const [result, setResult] = useState<BuildResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<ViewMode>('puzzle');
  const [filled, setFilled] = useState<Uint8Array>(() => new Uint8Array(0));
  const [selectedColor, setSelectedColor] = useState<number | null>(0);

  useEffect(() => {
    const engine = new PuzzleEngine();
    engineRef.current = engine;
    return () => engine.dispose();
  }, []);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    loadSourceImage(file, resolution)
      .then((loaded) => !cancelled && setSource(loaded))
      .catch((err: unknown) => !cancelled && setError(`Could not read image: ${String(err)}`));
    return () => {
      cancelled = true;
    };
  }, [file, resolution]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!source || !engine) return;
    const timer = window.setTimeout(() => {
      const token = ++requestRef.current;
      setBusy(true);
      const options = resolvePuzzleOptions(source.width, source.height, settings);
      engine
        .build(source, options)
        .then((built) => {
          if (token !== requestRef.current) return;
          setResult(built);
          setFilled(new Uint8Array(built.puzzle.regionCount));
          setSelectedColor(0);
          setError(null);
        })
        .catch((err: unknown) => token === requestRef.current && setError(String(err)))
        .finally(() => token === requestRef.current && setBusy(false));
    }, REBUILD_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [source, settings]);

  const puzzle = result?.puzzle ?? null;

  const filledArea = useMemo(() => {
    const totals = new Int32Array(puzzle?.colorCount ?? 0);
    if (!puzzle) return totals;
    for (let r = 0; r < puzzle.regionCount; r++) {
      if (filled[r]) totals[puzzle.regionColor[r]] += puzzle.regionArea[r];
    }
    return totals;
  }, [puzzle, filled]);

  const stats = useMemo(() => {
    if (!puzzle) return null;
    let smallest = Infinity;
    let labelHidden = 0;
    for (let r = 0; r < puzzle.regionCount; r++) {
      smallest = Math.min(smallest, puzzle.regionArea[r]);
      if (puzzle.anchorRadius[r] < TINY_LABEL_RADIUS_PX) labelHidden++;
    }
    return { smallest, labelHidden };
  }, [puzzle]);

  const handleRegionTap = (region: number) => {
    if (!puzzle || mode !== 'puzzle' || filled[region]) return;
    if (puzzle.regionColor[region] !== selectedColor) return;
    const next = filled.slice();
    next[region] = 1;
    setFilled(next);
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    if (chosen) setFile(chosen);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    const dropped = event.dataTransfer.files[0];
    if (dropped?.type.startsWith('image/')) setFile(dropped);
  };

  return (
    <div className="app">
      <header className="toolbar">
        <label className="button primary">
          Load photo
          <input type="file" accept="image/*" onChange={handleFileInput} hidden />
        </label>

        <div className="segmented" role="radiogroup" aria-label="View mode">
          {VIEW_MODES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              className={mode === value ? 'is-active' : ''}
              onClick={() => setMode(value)}
            >
              {label}
            </button>
          ))}
        </div>

        <details className="settings" open>
          <summary>Tuning</summary>
          <div className="controls">
            <label>
              Colors <output>{settings.colorCount}</output>
              <input
                type="range"
                min={COLOR_COUNT_MIN}
                max={COLOR_COUNT_MAX}
                value={settings.colorCount}
                onChange={updateSetting('colorCount')}
              />
            </label>
            <label>
              Detail <output>{settings.detailLevel}</output>
              <input
                type="range"
                min={1}
                max={DETAIL_MIN_AREA_PER_MEGAPIXEL.length}
                value={settings.detailLevel}
                onChange={updateSetting('detailLevel')}
              />
            </label>
            <label>
              Smoothing <output>{settings.blurRadius}</output>
              <input
                type="range"
                min={0}
                max={BLUR_RADIUS_MAX}
                value={settings.blurRadius}
                onChange={updateSetting('blurRadius')}
              />
            </label>
            <label>
              Contrast <output>{settings.contrastStep}</output>
              <input
                type="range"
                min={0}
                max={ENHANCE_STEPS}
                value={settings.contrastStep}
                onChange={updateSetting('contrastStep')}
              />
            </label>
            <label>
              Vibrance <output>{settings.vibranceStep}</output>
              <input
                type="range"
                min={0}
                max={ENHANCE_STEPS}
                value={settings.vibranceStep}
                onChange={updateSetting('vibranceStep')}
              />
            </label>
            <label>
              Resolution
              <select value={resolution} onChange={(e) => setResolution(Number(e.target.value))}>
                {WORKING_RESOLUTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}px
                  </option>
                ))}
              </select>
            </label>
          </div>
          {result && stats && (
            <p className="stats">
              {result.puzzle.width}x{result.puzzle.height} | {result.puzzle.regionCount} regions |{' '}
              {result.puzzle.colorCount} colors | smallest {stats.smallest}px | {stats.labelHidden} tiny labels |{' '}
              {Math.round(result.elapsedMs)}ms
            </p>
          )}
        </details>
      </header>

      <main className="stage" onDragOver={(e) => e.preventDefault()} onDrop={handleDrop}>
        {puzzle ? (
          <PuzzleView
            puzzle={puzzle}
            filled={filled}
            mode={mode}
            highlightColor={selectedColor}
            original={source?.canvas ?? null}
            onRegionTap={handleRegionTap}
          />
        ) : (
          <div className="empty">
            <p>Load or drop a photo to start.</p>
            <p className="hint">Pinch or scroll to zoom. Drag to pan. Tap a region to fill it.</p>
          </div>
        )}
        {busy && <div className="busy">Processing...</div>}
        {error && <div className="error">{error}</div>}
      </main>

      {puzzle && (
        <footer className="palette-dock">
          <Palette puzzle={puzzle} filledArea={filledArea} selected={selectedColor} onSelect={setSelectedColor} />
        </footer>
      )}
    </div>
  );
}
