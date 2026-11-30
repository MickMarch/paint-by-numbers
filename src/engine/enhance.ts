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

/**
 * Adaptive auto-contrast on L plus vibrance on chroma, in place.
 * contrast and vibrance are strengths in [0, 1].
 */
export function enhanceLab(lab: Float32Array, pixelCount: number, contrast: number, vibrance: number): void {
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
        lab[o] += (stretched - lab[o]) * contrast;
      }
    }
  }

  if (vibrance > 0) {
    for (let p = 0; p < pixelCount; p++) {
      const o = p * LAB_CHANNELS;
      const chroma = Math.hypot(lab[o + 1], lab[o + 2]);
      const dullness = 1 - Math.min(1, chroma / VIBRANCE_CHROMA_REFERENCE);
      const gain = 1 + vibrance * VIBRANCE_MAX_GAIN * dullness;
      lab[o + 1] *= gain;
      lab[o + 2] *= gain;
    }
  }
}
