import { useState, type ChangeEvent, type KeyboardEvent } from 'react';
import type { PuzzleEngine } from '../engine/client';
import {
  BLUR_RADIUS_MAX,
  COLOR_COUNT_MAX,
  COLOR_COUNT_MIN,
  CUSTOM_DIFFICULTY_ID,
  DETAIL_MIN_AREA_PER_MEGAPIXEL,
  DIFFICULTY_LEVELS,
  ENHANCE_STEPS,
  LOOK_PRESETS,
  SHIFT_STEPS,
  WORKING_RESOLUTIONS,
  formatEffortEstimate,
  matchDifficulty,
  matchLookPreset,
  type TuningSettings,
} from '../engine/config';
import type { SourceImage } from '../engine/image';
import type { Puzzle } from '../engine/pipeline';
import { useLookThumbnails } from '../hooks/useLookThumbnails';
import { usePuzzleBuild } from '../hooks/usePuzzleBuild';
import { LookStrip } from './LookStrip';
import { PuzzleView } from './PuzzleView';

const SLIDERS: { key: keyof TuningSettings; label: string; min: number; max: number }[] = [
  { key: 'colorCount', label: 'Colors', min: COLOR_COUNT_MIN, max: COLOR_COUNT_MAX },
  { key: 'detailLevel', label: 'Detail', min: 1, max: DETAIL_MIN_AREA_PER_MEGAPIXEL.length },
  { key: 'blurRadius', label: 'Smoothing', min: 0, max: BLUR_RADIUS_MAX },
  { key: 'autoColorStep', label: 'Auto color', min: 0, max: ENHANCE_STEPS },
  { key: 'temperatureStep', label: 'Temperature', min: -SHIFT_STEPS, max: SHIFT_STEPS },
  { key: 'tintStep', label: 'Tint', min: -SHIFT_STEPS, max: SHIFT_STEPS },
  { key: 'contrastStep', label: 'Contrast', min: 0, max: ENHANCE_STEPS },
  { key: 'vibranceStep', label: 'Vibrance', min: 0, max: ENHANCE_STEPS },
];
const COMPARE_KEYS = new Set([' ', 'Enter']);
const NO_OP = () => {};

interface DesignScreenProps {
  engine: PuzzleEngine | null;
  thumbnailEngine: PuzzleEngine | null;
  source: SourceImage;
  thumbnailSource: SourceImage | null;
  settings: TuningSettings;
  onSettingsChange(settings: TuningSettings): void;
  resolution: number;
  onResolutionChange(resolution: number): void;
  onNewPhoto(): void;
  onStart(puzzle: Puzzle): void;
}

export function DesignScreen(props: DesignScreenProps) {
  const { settings, onSettingsChange } = props;
  const { result, busy, error } = usePuzzleBuild(props.engine, props.source, settings);
  const thumbnails = useLookThumbnails(props.thumbnailEngine, props.thumbnailSource, settings);
  const [comparing, setComparing] = useState(false);

  const lookId = matchLookPreset(settings);
  const difficultyId = matchDifficulty(settings);
  const puzzle = result?.puzzle ?? null;

  const applyLook = (id: string) => {
    const preset = LOOK_PRESETS.find((candidate) => candidate.id === id);
    if (preset) onSettingsChange({ ...settings, ...preset.look });
  };
  const applyDifficulty = (id: string) => {
    const level = DIFFICULTY_LEVELS.find((candidate) => candidate.id === id);
    if (level) onSettingsChange({ ...settings, colorCount: level.colorCount, detailLevel: level.detailLevel });
  };
  const updateSetting = (key: keyof TuningSettings) => (event: ChangeEvent<HTMLInputElement>) =>
    onSettingsChange({ ...settings, [key]: Number(event.target.value) });
  const handleCompareKey = (pressed: boolean) => (event: KeyboardEvent) => {
    if (COMPARE_KEYS.has(event.key)) {
      event.preventDefault();
      setComparing(pressed);
    }
  };

  return (
    <div className="design">
      <header className="design-header">
        <div>
          <h1>Design your painting</h1>
          <p>This is how it will look when you finish. Pick a look and difficulty, then start painting.</p>
        </div>
        <button type="button" className="button" onClick={props.onNewPhoto}>
          New photo
        </button>
      </header>

      <main className="stage design-stage">
        {puzzle && (
          <PuzzleView
            puzzle={puzzle}
            filled={EMPTY_FILL}
            mode={comparing ? 'original' : 'preview'}
            highlightColor={null}
            original={props.source.canvas}
            onRegionTap={NO_OP}
          />
        )}
        {puzzle && (
          <button
            type="button"
            className="compare-button"
            onPointerDown={() => setComparing(true)}
            onPointerUp={() => setComparing(false)}
            onPointerLeave={() => setComparing(false)}
            onPointerCancel={() => setComparing(false)}
            onKeyDown={handleCompareKey(true)}
            onKeyUp={handleCompareKey(false)}
            onContextMenu={(event) => event.preventDefault()}
          >
            {comparing ? 'Original photo' : 'Hold to compare'}
          </button>
        )}
        {busy && <div className="busy">Updating preview...</div>}
        {error && <div className="error">{error}</div>}
      </main>

      <section className="design-panel">
        <div className="panel-section">
          <h2>Look</h2>
          <LookStrip thumbnails={thumbnails} selectedId={lookId} onSelect={applyLook} />
        </div>

        <div className="panel-section">
          <h2>Difficulty</h2>
          <div className="segmented difficulty" role="radiogroup" aria-label="Difficulty">
            {DIFFICULTY_LEVELS.map((level) => (
              <button
                key={level.id}
                type="button"
                role="radio"
                aria-checked={difficultyId === level.id}
                className={difficultyId === level.id ? 'is-active' : ''}
                onClick={() => applyDifficulty(level.id)}
              >
                {level.label}
              </button>
            ))}
          </div>
          {puzzle && (
            <p className="estimate">
              {difficultyId === CUSTOM_DIFFICULTY_ID && 'Custom | '}
              {puzzle.colorCount} colors | {puzzle.regionCount} areas | {formatEffortEstimate(puzzle.regionCount)}
            </p>
          )}
        </div>

        <details className="panel-section advanced">
          <summary>Advanced</summary>
          <div className="controls">
            {SLIDERS.map(({ key, label, min, max }) => (
              <label key={key}>
                {label} <output>{settings[key]}</output>
                <input type="range" min={min} max={max} value={settings[key]} onChange={updateSetting(key)} />
              </label>
            ))}
            <label>
              Resolution
              <select value={props.resolution} onChange={(e) => props.onResolutionChange(Number(e.target.value))}>
                {WORKING_RESOLUTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}px
                  </option>
                ))}
              </select>
            </label>
          </div>
        </details>

        <button
          type="button"
          className="button primary start-button"
          disabled={!puzzle || busy}
          onClick={() => puzzle && props.onStart(puzzle)}
        >
          Start painting
        </button>
      </section>
    </div>
  );
}

const EMPTY_FILL = new Uint8Array(0);
