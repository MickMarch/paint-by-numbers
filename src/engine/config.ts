import type { EnhanceOptions } from './enhance';

export const WORKING_RESOLUTIONS = [800, 1200, 1600] as const;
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

export interface PuzzleOptions extends EnhanceOptions {
  colorCount: number;
  minArea: number;
  minRadius: number;
  blurRadius: number;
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
  colorCount: number;
  detailLevel: number;
  blurRadius: number;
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
  { id: 'natural', label: 'Natural', look: { autoColorStep: 5, temperatureStep: 0, tintStep: 0, contrastStep: 5, vibranceStep: 4 } },
  { id: 'auto-fix', label: 'Auto fix', look: { autoColorStep: 10, temperatureStep: 0, tintStep: 0, contrastStep: 8, vibranceStep: 6 } },
  { id: 'vivid', label: 'Vivid', look: { autoColorStep: 6, temperatureStep: 0, tintStep: 0, contrastStep: 7, vibranceStep: 10 } },
  { id: 'soft', label: 'Soft', look: { autoColorStep: 4, temperatureStep: 0, tintStep: 0, contrastStep: 2, vibranceStep: 1 } },
  { id: 'warm', label: 'Warm', look: { autoColorStep: 8, temperatureStep: 4, tintStep: 0, contrastStep: 5, vibranceStep: 5 } },
  { id: 'cool', label: 'Cool', look: { autoColorStep: 8, temperatureStep: -4, tintStep: 0, contrastStep: 5, vibranceStep: 5 } },
  { id: 'untouched', label: 'Untouched', look: { autoColorStep: 0, temperatureStep: 0, tintStep: 0, contrastStep: 0, vibranceStep: 0 } },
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

/** Rough average time to find and fill one area, used for the effort estimate. */
const SECONDS_PER_REGION = 10;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const MINIMUM_ESTIMATE_MINUTES = 5;
const ESTIMATE_ROUNDING_MINUTES = 5;

export function formatEffortEstimate(regionCount: number): string {
  const rawMinutes = (regionCount * SECONDS_PER_REGION) / SECONDS_PER_MINUTE;
  const minutes = Math.max(
    MINIMUM_ESTIMATE_MINUTES,
    Math.round(rawMinutes / ESTIMATE_ROUNDING_MINUTES) * ESTIMATE_ROUNDING_MINUTES,
  );
  if (minutes < MINUTES_PER_HOUR) return `about ${minutes} min`;
  const hours = Math.round((minutes / MINUTES_PER_HOUR) * 2) / 2;
  return `about ${hours} hr`;
}
