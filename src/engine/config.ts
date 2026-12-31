import type { EnhanceOptions } from './enhance';
import type { BoardColorId } from './boards';
import { DEFAULT_MATERIAL, materialInfo, type GridMaterial } from './materials';
import { paintBrand, type PaintBrandId } from './paints';

export const WORKING_RESOLUTIONS = [800, 1200, 1600, 2000, 2400] as const;
export const DEFAULT_WORKING_RESOLUTION = 1200;

export const COLOR_COUNT_MIN = 10;
export const COLOR_COUNT_MAX = 30;
export const DEFAULT_COLOR_COUNT = 18;

/**
 * Minimum region area per detail level, in pixels per megapixel of working image.
 * Index 0 is the coarsest level (fewest, largest regions).
 */
export const DETAIL_MIN_AREA_PER_MEGAPIXEL = [900, 600, 400, 260, 170, 110, 70, 40] as const;
export const DEFAULT_DETAIL_LEVEL = 4;

/** Regions whose widest inscribed circle is thinner than this (per megapixel scale) get merged. */
export const MIN_REGION_RADIUS_PX = 2;

export const BLUR_RADIUS_MAX = 3;
export const DEFAULT_BLUR_RADIUS = 1;

/** Strength sliders run 0..ENHANCE_STEPS and map to [0, 1]. */
export const ENHANCE_STEPS = 10;
/** Temperature and tint sliders run -SHIFT_STEPS..SHIFT_STEPS. */
export const SHIFT_STEPS = 10;
/** LAB units moved per temperature or tint step. */
export const LAB_SHIFT_PER_STEP = 1.5;

export const KMEANS_SAMPLE_LIMIT = 40000;
export const KMEANS_MAX_ITERATIONS = 24;
export const KMEANS_CONVERGENCE_DELTA = 0.5;
export const KMEANS_SEED = 0x2f6b1d3a;

export const PIXELS_PER_MEGAPIXEL = 1_000_000;

/** Paint fills outlined regions; beads fill a square grid one cell at a time. */
export type PuzzleKind = 'paint' | 'beads';
export const DEFAULT_PUZZLE_KIND: PuzzleKind = 'paint';

/** Absorbs float error so an exact fit is not cropped by a whole bead. */
const GRID_ROUNDING_EPSILON = 1e-6;

export const DEFAULT_BEAD_SHORT_SIDE = materialInfo(DEFAULT_MATERIAL).defaultShortSide;

/** Grid cell counts drawn from the photo; the longer side is cropped by under one bead. */
export function beadGridSize(width: number, height: number, shortSide: number): { columns: number; rows: number } {
  const cellSize = Math.min(width, height) / shortSide;
  return {
    columns: Math.max(1, Math.floor(width / cellSize + GRID_ROUNDING_EPSILON)),
    rows: Math.max(1, Math.floor(height / cellSize + GRID_ROUNDING_EPSILON)),
  };
}

export interface PuzzleOptions extends EnhanceOptions {
  kind: PuzzleKind;
  colorCount: number;
  minArea: number;
  minRadius: number;
  blurRadius: number;
  /** Beads along the shorter side of the picture. */
  beadShortSide: number;
  material: GridMaterial;
  /** Limits paint colors to one store paint line; null allows any color. */
  paintBrand: PaintBrandId | null;
}

/** Photo correction applied before colors are chosen. */
export interface LookSettings {
  autoColorStep: number;
  temperatureStep: number;
  tintStep: number;
  contrastStep: number;
  vibranceStep: number;
}

export interface TuningSettings extends LookSettings {
  /** Missing on paintings saved before bead mode existed. */
  kind?: PuzzleKind;
  beadShortSide?: number;
  material?: GridMaterial;
  /** Pixel art only; missing means the material's own board. */
  boardColor?: BoardColorId;
  /** Missing or null on paintings that allow any color. */
  paintBrand?: PaintBrandId | null;
  /** Swaps the photo's colors for a random theme with the same lightness. Digital only, so no paint brand. */
  surprise?: boolean;
  /** Any color can go anywhere while painting. Missing means classic; never changes the puzzle itself. */
  realistic?: boolean;
  colorCount: number;
  detailLevel: number;
  blurRadius: number;
}

/** True when two paintings were made with the same choices; a missing option matches an empty one. */
export function sameSettings(a: TuningSettings, b: TuningSettings): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof TuningSettings>;
  return [...keys].every((key) => (a[key] ?? null) === (b[key] ?? null));
}

export const LOOK_KEYS: (keyof LookSettings)[] = [
  'autoColorStep',
  'temperatureStep',
  'tintStep',
  'contrastStep',
  'vibranceStep',
];

export interface LookPreset {
  id: string;
  label: string;
  look: LookSettings;
}

export const LOOK_PRESETS: LookPreset[] = [
  {
    id: 'natural',
    label: 'Natural',
    look: { autoColorStep: 5, temperatureStep: 0, tintStep: 0, contrastStep: 5, vibranceStep: 4 },
  },
  {
    id: 'auto-fix',
    label: 'Auto fix',
    look: { autoColorStep: 10, temperatureStep: 0, tintStep: 0, contrastStep: 8, vibranceStep: 6 },
  },
  {
    id: 'vivid',
    label: 'Vivid',
    look: { autoColorStep: 6, temperatureStep: 0, tintStep: 0, contrastStep: 7, vibranceStep: 10 },
  },
  {
    id: 'soft',
    label: 'Soft',
    look: { autoColorStep: 4, temperatureStep: 0, tintStep: 0, contrastStep: 2, vibranceStep: 1 },
  },
  {
    id: 'warm',
    label: 'Warm',
    look: { autoColorStep: 8, temperatureStep: 4, tintStep: 0, contrastStep: 5, vibranceStep: 5 },
  },
  {
    id: 'cool',
    label: 'Cool',
    look: { autoColorStep: 8, temperatureStep: -4, tintStep: 0, contrastStep: 5, vibranceStep: 5 },
  },
  {
    id: 'untouched',
    label: 'Untouched',
    look: { autoColorStep: 0, temperatureStep: 0, tintStep: 0, contrastStep: 0, vibranceStep: 0 },
  },
];

export const DEFAULT_LOOK_PRESET = LOOK_PRESETS[0];
export const CUSTOM_LOOK_ID = 'custom';

export function matchLookPreset(settings: LookSettings): string {
  const match = LOOK_PRESETS.find((preset) => LOOK_KEYS.every((key) => preset.look[key] === settings[key]));
  return match ? match.id : CUSTOM_LOOK_ID;
}

export function resolvePuzzleOptions(width: number, height: number, settings: TuningSettings): PuzzleOptions {
  const megapixels = (width * height) / PIXELS_PER_MEGAPIXEL;
  const levelIndex = Math.min(Math.max(settings.detailLevel, 1), DETAIL_MIN_AREA_PER_MEGAPIXEL.length) - 1;
  return {
    kind: settings.kind ?? DEFAULT_PUZZLE_KIND,
    beadShortSide: settings.beadShortSide ?? DEFAULT_BEAD_SHORT_SIDE,
    material: materialInfo(settings.material).id,
    paintBrand: settings.surprise ? null : (paintBrand(settings.paintBrand)?.id ?? null),
    colorCount: settings.colorCount,
    minArea: Math.max(1, Math.round(DETAIL_MIN_AREA_PER_MEGAPIXEL[levelIndex] * megapixels)),
    minRadius: MIN_REGION_RADIUS_PX * Math.sqrt(megapixels),
    blurRadius: settings.blurRadius,
    whiteBalance: settings.autoColorStep / ENHANCE_STEPS,
    temperature: settings.temperatureStep * LAB_SHIFT_PER_STEP,
    tint: settings.tintStep * LAB_SHIFT_PER_STEP,
    contrast: settings.contrastStep / ENHANCE_STEPS,
    vibrance: settings.vibranceStep / ENHANCE_STEPS,
  };
}

export interface DifficultyLevel {
  id: string;
  label: string;
  colorCount: number;
  detailLevel: number;
}

export const DIFFICULTY_LEVELS: DifficultyLevel[] = [
  { id: 'easy', label: 'Easy', colorCount: 12, detailLevel: 2 },
  { id: 'medium', label: 'Medium', colorCount: 18, detailLevel: 4 },
  { id: 'hard', label: 'Hard', colorCount: 24, detailLevel: 6 },
  { id: 'expert', label: 'Expert', colorCount: 30, detailLevel: 8 },
];

export const DEFAULT_DIFFICULTY = DIFFICULTY_LEVELS[1];
export const CUSTOM_DIFFICULTY_ID = 'custom';

export function matchDifficulty(settings: Pick<TuningSettings, 'colorCount' | 'detailLevel'>): string {
  const match = DIFFICULTY_LEVELS.find(
    (level) => level.colorCount === settings.colorCount && level.detailLevel === settings.detailLevel,
  );
  return match ? match.id : CUSTOM_DIFFICULTY_ID;
}
