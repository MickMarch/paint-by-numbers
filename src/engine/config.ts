export const WORKING_RESOLUTIONS = [800, 1200, 1600] as const;
export const DEFAULT_WORKING_RESOLUTION = 1200;

export const COLOR_COUNT_MIN = 10;
export const COLOR_COUNT_MAX = 30;
export const DEFAULT_COLOR_COUNT = 16;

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

/** Enhancement sliders run 0..ENHANCE_STEPS and map to strengths in [0, 1]. */
export const ENHANCE_STEPS = 10;
export const DEFAULT_CONTRAST_STEP = 5;
export const DEFAULT_VIBRANCE_STEP = 4;

export const KMEANS_SAMPLE_LIMIT = 40000;
export const KMEANS_MAX_ITERATIONS = 24;
export const KMEANS_CONVERGENCE_DELTA = 0.5;
export const KMEANS_SEED = 0x2f6b1d3a;

export const PIXELS_PER_MEGAPIXEL = 1_000_000;

export interface PuzzleOptions {
  colorCount: number;
  minArea: number;
  minRadius: number;
  blurRadius: number;
  contrast: number;
  vibrance: number;
}

export interface TuningSettings {
  colorCount: number;
  detailLevel: number;
  blurRadius: number;
  contrastStep: number;
  vibranceStep: number;
}

export function resolvePuzzleOptions(width: number, height: number, settings: TuningSettings): PuzzleOptions {
  const { colorCount, detailLevel, blurRadius, contrastStep, vibranceStep } = settings;
  const megapixels = (width * height) / PIXELS_PER_MEGAPIXEL;
  const levelIndex = Math.min(Math.max(detailLevel, 1), DETAIL_MIN_AREA_PER_MEGAPIXEL.length) - 1;
  return {
    colorCount,
    minArea: Math.max(1, Math.round(DETAIL_MIN_AREA_PER_MEGAPIXEL[levelIndex] * megapixels)),
    minRadius: MIN_REGION_RADIUS_PX * Math.sqrt(megapixels),
    blurRadius,
    contrast: contrastStep / ENHANCE_STEPS,
    vibrance: vibranceStep / ENHANCE_STEPS,
  };
}
