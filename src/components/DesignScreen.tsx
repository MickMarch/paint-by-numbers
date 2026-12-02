import { useState, type ChangeEvent, type CSSProperties, type KeyboardEvent } from 'react';
import type { PuzzleEngine } from '../engine/client';
import {
  BLUR_RADIUS_MAX,
  COLOR_COUNT_MAX,
  COLOR_COUNT_MIN,
  CUSTOM_DIFFICULTY_ID,
  DEFAULT_LEAD_STEP,
  DEFAULT_PUZZLE_KIND,
  DETAIL_MIN_AREA_PER_MEGAPIXEL,
  DIFFICULTY_LEVELS,
  ENHANCE_STEPS,
  LOOK_PRESETS,
  SHIFT_STEPS,
  LEAD_OPTIONS,
  WORKING_RESOLUTIONS,
  isRegionKind,
  matchDifficulty,
  matchLookPreset,
  type PuzzleKind,
  type TuningSettings,
} from '../engine/config';
import { creditLine, type PhotoCredit } from '../engine/dailyPhoto';
import type { SourceImage } from '../engine/image';
import { MATERIALS, materialInfo, type GridMaterial } from '../engine/materials';
import { PAINT_BRANDS, paintBrand, type PaintBrandId } from '../engine/paints';
import type { Puzzle } from '../engine/pipeline';
import { useLookThumbnails } from '../hooks/useLookThumbnails';
import { usePuzzleBuild } from '../hooks/usePuzzleBuild';
import { BoardView } from './BoardView';
import { LookStrip } from './LookStrip';

type SliderKey = Exclude<
  keyof TuningSettings,
  'kind' | 'beadShortSide' | 'material' | 'paintBrand' | 'surprise' | 'leadStep'
>;

/** Sliders marked regionOnly shape outlined regions and do nothing for bead grids. */
const SLIDERS: { key: SliderKey; label: string; min: number; max: number; regionOnly?: boolean }[] = [
  { key: 'colorCount', label: 'Colors', min: COLOR_COUNT_MIN, max: COLOR_COUNT_MAX },
  { key: 'detailLevel', label: 'Detail', min: 1, max: DETAIL_MIN_AREA_PER_MEGAPIXEL.length, regionOnly: true },
  { key: 'blurRadius', label: 'Smoothing', min: 0, max: BLUR_RADIUS_MAX, regionOnly: true },
  { key: 'autoColorStep', label: 'Auto color', min: 0, max: ENHANCE_STEPS },
  { key: 'temperatureStep', label: 'Temperature', min: -SHIFT_STEPS, max: SHIFT_STEPS },
  { key: 'tintStep', label: 'Tint', min: -SHIFT_STEPS, max: SHIFT_STEPS },
  { key: 'contrastStep', label: 'Contrast', min: 0, max: ENHANCE_STEPS },
  { key: 'vibranceStep', label: 'Vibrance', min: 0, max: ENHANCE_STEPS },
];
const COMPARE_KEYS = new Set([' ', 'Enter']);

const KIND_OPTIONS: { kind: PuzzleKind; label: string }[] = [
  { kind: 'paint', label: 'Paint by numbers' },
  { kind: 'glass', label: 'Stained glass' },
  { kind: 'beads', label: 'Pixel art' },
];

const KIND_COPY: Record<PuzzleKind, { title: string; intro: string; start: string }> = {
  paint: {
    title: 'Design your painting',
    intro: 'This is how it will look when you finish. Pick a look and difficulty, then start painting.',
    start: 'Start painting',
  },
  glass: {
    title: 'Design your stained glass',
    intro:
      'This is how it will look when every piece is colored. Small slivers join their neighbors so each piece fits between its leads.',
    start: 'Start coloring',
  },
  beads: {
    title: 'Design your pixel art',
    intro: 'This is how it will look when every piece is placed. Pick a material, size, look and difficulty.',
    start: 'Start placing',
  },
};
const NO_OP = () => {};
const PAINT_OPTIONS: { id: PaintBrandId | null; label: string }[] = [
  { id: null, label: 'Any color' },
  ...PAINT_BRANDS.map((option) => ({ id: option.id, label: option.shortLabel })),
];
const COLOR_OPTIONS: { surprise: boolean; label: string }[] = [
  { surprise: false, label: 'Photo colors' },
  { surprise: true, label: 'Surprise colors' },
];
const SURPRISE_INTRO =
  'Surprise colors: the preview is in gray because every color will be swapped for a random theme with the same lights and darks. You will see it come together as you paint.';
/** Color the material picker shows each sample piece in. */
const MATERIAL_SAMPLE_COLOR = '#4f46e5';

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
  credit?: PhotoCredit;
}

export function DesignScreen(props: DesignScreenProps) {
  const { settings, onSettingsChange } = props;
  const { result, busy, error } = usePuzzleBuild(props.engine, props.source, settings);
  const thumbnails = useLookThumbnails(props.thumbnailEngine, props.thumbnailSource, settings);
  const [comparing, setComparing] = useState(false);

  const kind = settings.kind ?? DEFAULT_PUZZLE_KIND;
  const regions = isRegionKind(kind);
  const leadStep = settings.leadStep ?? DEFAULT_LEAD_STEP;
  const info = materialInfo(settings.material);
  const material = info.id;
  // A size picked for another material may not be offered for this one.
  const beadShortSide = info.shortSides.includes(settings.beadShortSide ?? NaN)
    ? (settings.beadShortSide as number)
    : info.defaultShortSide;
  const copy = KIND_COPY[kind];
  const lookId = matchLookPreset(settings);
  const difficultyId = matchDifficulty(settings);
  const puzzle = result?.puzzle ?? null;
  const surprise = settings.surprise ?? false;
  const brand = surprise ? null : paintBrand(settings.paintBrand);

  const applyMaterial = (next: GridMaterial) => {
    const nextInfo = materialInfo(next);
    const keepSize = nextInfo.shortSides.includes(beadShortSide);
    onSettingsChange({
      ...settings,
      material: next,
      beadShortSide: keepSize ? beadShortSide : nextInfo.defaultShortSide,
    });
  };
  const applyLook = (id: string) => {
    const preset = LOOK_PRESETS.find((candidate) => candidate.id === id);
    if (preset) onSettingsChange({ ...settings, ...preset.look });
  };
  const applyDifficulty = (id: string) => {
    const level = DIFFICULTY_LEVELS.find((candidate) => candidate.id === id);
    if (level) onSettingsChange({ ...settings, colorCount: level.colorCount, detailLevel: level.detailLevel });
  };
  const updateSetting = (key: SliderKey) => (event: ChangeEvent<HTMLInputElement>) =>
    onSettingsChange({ ...settings, [key]: Number(event.target.value) });
  const handleCompareKey = (pressed: boolean) => (event: KeyboardEvent) => {
    if (COMPARE_KEYS.has(event.key)) {
      event.preventDefault();
      setComparing(pressed);
    }
  };

  return (
    <div className={`design${surprise ? ' is-surprise' : ''}`}>
      <header className="design-header">
        <div>
          <h1>{copy.title}</h1>
          <p>{surprise ? SURPRISE_INTRO : copy.intro}</p>
          {props.credit && (
            <p className="photo-credit">
              <a href={props.credit.url} target="_blank" rel="noreferrer">
                {creditLine(props.credit)}
              </a>
            </p>
          )}
        </div>
        <button type="button" className="button" onClick={props.onNewPhoto}>
          Cancel
        </button>
      </header>

      <main className={`stage design-stage${surprise && !comparing ? ' is-surprise' : ''}`}>
        {puzzle && (
          <BoardView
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
          <h2>Make</h2>
          <div className="segmented" role="radiogroup" aria-label="Make">
            {KIND_OPTIONS.map((option) => (
              <button
                key={option.kind}
                type="button"
                role="radio"
                aria-checked={kind === option.kind}
                className={kind === option.kind ? 'is-active' : ''}
                onClick={() => onSettingsChange({ ...settings, kind: option.kind })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {kind === 'glass' && (
          <div className="panel-section">
            <h2>Lead lines</h2>
            <div className="segmented" role="radiogroup" aria-label="Lead lines">
              {LEAD_OPTIONS.map((option, step) => (
                <button
                  key={option.label}
                  type="button"
                  role="radio"
                  aria-checked={leadStep === step}
                  className={leadStep === step ? 'is-active' : ''}
                  onClick={() => onSettingsChange({ ...settings, leadStep: step })}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="estimate">Bolder leads look chunkier and merge more small pieces.</p>
          </div>
        )}

        {kind === 'beads' && (
          <>
            <div className="panel-section">
              <h2>Material</h2>
              <div className="material-picker" role="radiogroup" aria-label="Material">
                {MATERIALS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={material === option.id}
                    className={`material-option${material === option.id ? ' is-active' : ''}`}
                    onClick={() => applyMaterial(option.id)}
                  >
                    <span
                      className={`piece piece-${option.id}`}
                      style={{ '--swatch': MATERIAL_SAMPLE_COLOR } as CSSProperties}
                      aria-hidden="true"
                    />
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="panel-section">
              <h2>Size</h2>
              <div className="segmented" role="radiogroup" aria-label={`${info.unit} on the shorter side`}>
                {info.shortSides.map((side) => (
                  <button
                    key={side}
                    type="button"
                    role="radio"
                    aria-checked={beadShortSide === side}
                    className={beadShortSide === side ? 'is-active' : ''}
                    onClick={() => onSettingsChange({ ...settings, beadShortSide: side })}
                  >
                    {side}
                  </button>
                ))}
              </div>
              <p className="estimate">{info.sizeNote}</p>
            </div>
          </>
        )}

        <div className="panel-section">
          <h2>Colors</h2>
          <div className="segmented" role="radiogroup" aria-label="Colors">
            {COLOR_OPTIONS.map((option) => (
              <button
                key={option.label}
                type="button"
                role="radio"
                aria-checked={surprise === option.surprise}
                className={surprise === option.surprise ? 'is-active' : ''}
                onClick={() => onSettingsChange({ ...settings, surprise: option.surprise })}
              >
                {option.label}
              </button>
            ))}
          </div>
          {surprise && (
            <p className="estimate">A random color theme, kept secret until you finish. For playing in the app.</p>
          )}
        </div>

        {kind === 'paint' && !surprise && (
          <div className="panel-section">
            <h2>Paints</h2>
            <div className="segmented" role="radiogroup" aria-label="Paints">
              {PAINT_OPTIONS.map((option) => (
                <button
                  key={option.label}
                  type="button"
                  role="radio"
                  aria-checked={brand?.id === option.id || (!brand && option.id === null)}
                  className={brand?.id === option.id || (!brand && option.id === null) ? 'is-active' : ''}
                  onClick={() => onSettingsChange({ ...settings, paintBrand: option.id })}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="estimate">
              {brand
                ? `Every color is a real ${brand.label} bottle, sold at ${brand.stores}. Screen colors are close, not exact.`
                : 'Any color, for painting in the app. Pick a paint brand to print a kit you can buy paints for.'}
            </p>
          </div>
        )}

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
              {puzzle.colorCount} colors |{' '}
              {puzzle.kind === 'beads'
                ? `${puzzle.width} x ${puzzle.height} ${info.unit} (${puzzle.regionCount.toLocaleString()})`
                : `${puzzle.regionCount} areas`}
            </p>
          )}
        </div>

        <details className="panel-section advanced">
          <summary>Advanced</summary>
          <div className="controls">
            {SLIDERS.filter((slider) => regions || !slider.regionOnly).map(({ key, label, min, max }) => (
              <label key={key}>
                {label} <output>{settings[key]}</output>
                <input type="range" min={min} max={max} value={settings[key]} onChange={updateSetting(key)} />
              </label>
            ))}
            {regions && (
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
            )}
          </div>
        </details>

        <button
          type="button"
          className="button primary start-button"
          disabled={!puzzle || busy}
          onClick={() => puzzle && props.onStart(puzzle)}
        >
          {copy.start}
        </button>
      </section>
    </div>
  );
}

const EMPTY_FILL = new Uint8Array(0);
