import { LAB_CHANNELS } from './color';

const LIGHTNESS_MAX = 100;
const HISTOGRAM_BINS = 256;
/** Fraction of darkest and brightest pixels ignored when finding the tonal range. */
const CONTRAST_CLIP_FRACTION = 0.01;
/** Skip stretching nearly flat images to avoid amplifying noise. */
const MIN_LIGHTNESS_RANGE = 5;
/** Gain applied to fully dull colors at maximum vibrance. */
const VIBRANCE_MAX_GAIN = 1.2;
/** Chroma at or above which colors receive no vibrance boost. */
const VIBRANCE_CHROMA_REFERENCE = 70;

function lightnessPercentile(histogram: Uint32Array, total: number, fraction: number): number {
  const target = total * fraction;
  let running = 0;
  for (let bin = 0; bin < HISTOGRAM_BINS; bin++) {
    running += histogram[bin];
    if (running >= target) return (bin / (HISTOGRAM_BINS - 1)) * LIGHTNESS_MAX;
  }
  return LIGHTNESS_MAX;
}

/** Chroma scale for neutral weighting; pixels far above it barely influence the cast estimate. */
const NEUTRAL_CHROMA = 12;
/** Lightness band trusted for cast estimation; extremes are often clipped or noisy. */
const CAST_MIN_LIGHTNESS = 10;
const CAST_MAX_LIGHTNESS = 95;

/** Lightness where highlight protection begins fading corrections out. */
const HIGHLIGHT_PROTECT_START = 78;

/**
 * 1 for midtones, easing to 0 toward pure white, so suns, lamps and specular
 * highlights keep their brightness and near-white color.
 */
function highlightWeight(lightness: number): number {
  if (lightness <= HIGHLIGHT_PROTECT_START) return 1;
  const t = Math.min(1, (lightness - HIGHLIGHT_PROTECT_START) / (LIGHTNESS_MAX - HIGHLIGHT_PROTECT_START));
  const smooth = t * t * (3 - 2 * t);
  return 1 - smooth;
}

export interface EnhanceOptions {
  /** Strength in [0, 1] for removing the estimated color cast. */
  whiteBalance: number;
  /** Shift along LAB b (positive is warmer). */
  temperature: number;
  /** Shift along LAB a (positive is more magenta). */
  tint: number;
  /** Strength in [0, 1]. */
  contrast: number;
  /** Strength in [0, 1]. */
  vibrance: number;
}

/**
 * Estimates the color cast as the neutral-weighted mean of a and b. Near-gray pixels
 * dominate, so genuinely colorful scenes (sunsets, foliage) are left mostly intact.
 */
function estimateColorCast(lab: Float32Array, pixelCount: number): { a: number; b: number } {
  let sumA = 0;
  let sumB = 0;
  let sumWeight = 0;
  for (let p = 0; p < pixelCount; p++) {
    const o = p * LAB_CHANNELS;
    const l = lab[o];
    if (l < CAST_MIN_LIGHTNESS || l > CAST_MAX_LIGHTNESS) continue;
    const a = lab[o + 1];
    const b = lab[o + 2];
    const chromaRatio = Math.hypot(a, b) / NEUTRAL_CHROMA;
    const weight = 1 / (1 + chromaRatio * chromaRatio);
    sumA += a * weight;
    sumB += b * weight;
    sumWeight += weight;
  }
  return sumWeight > 0 ? { a: sumA / sumWeight, b: sumB / sumWeight } : { a: 0, b: 0 };
}

/** Color cast removal, temperature/tint, auto-contrast and vibrance, in place. */
export function enhanceLab(lab: Float32Array, pixelCount: number, options: EnhanceOptions): void {
  const { whiteBalance, temperature, tint, contrast, vibrance } = options;

  const cast = whiteBalance > 0 ? estimateColorCast(lab, pixelCount) : { a: 0, b: 0 };
  const shiftA = tint - cast.a * whiteBalance;
  const shiftB = temperature - cast.b * whiteBalance;
  if (shiftA !== 0 || shiftB !== 0) {
    for (let p = 0; p < pixelCount; p++) {
      const o = p * LAB_CHANNELS;
      const weight = highlightWeight(lab[o]);
      lab[o + 1] += shiftA * weight;
      lab[o + 2] += shiftB * weight;
    }
  }

  if (contrast > 0) {
    const histogram = new Uint32Array(HISTOGRAM_BINS);
    for (let p = 0; p < pixelCount; p++) {
      const l = Math.min(LIGHTNESS_MAX, Math.max(0, lab[p * LAB_CHANNELS]));
      histogram[Math.round((l / LIGHTNESS_MAX) * (HISTOGRAM_BINS - 1))]++;
    }
    const low = lightnessPercentile(histogram, pixelCount, CONTRAST_CLIP_FRACTION);
    const high = lightnessPercentile(histogram, pixelCount, 1 - CONTRAST_CLIP_FRACTION);
    const range = high - low;
    if (range >= MIN_LIGHTNESS_RANGE) {
      for (let p = 0; p < pixelCount; p++) {
        const o = p * LAB_CHANNELS;
        const stretched = Math.min(LIGHTNESS_MAX, Math.max(0, ((lab[o] - low) / range) * LIGHTNESS_MAX));
        const target = lab[o] > HIGHLIGHT_PROTECT_START ? Math.max(stretched, lab[o]) : stretched;
        lab[o] += (target - lab[o]) * contrast;
      }
    }
  }

  if (vibrance > 0) {
    for (let p = 0; p < pixelCount; p++) {
      const o = p * LAB_CHANNELS;
      const chroma = Math.hypot(lab[o + 1], lab[o + 2]);
      const dullness = 1 - Math.min(1, chroma / VIBRANCE_CHROMA_REFERENCE);
      const gain = 1 + vibrance * VIBRANCE_MAX_GAIN * dullness * highlightWeight(lab[o]);
      lab[o + 1] *= gain;
      lab[o + 2] *= gain;
    }
  }
}
