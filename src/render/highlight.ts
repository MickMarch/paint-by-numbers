import { LAB_CHANNELS, isLabInGamut, labDistanceSq, labToRgb, rgbToLab } from '../engine/color';
import type { Puzzle } from '../engine/pipeline';
import type { Rgb } from './pieces';

const RGB_CHANNELS = 3;
/** LAB lightness of 25% gray. */
const LIGHT_GRAY_LIGHTNESS = 77;
const LIGHTNESS_OFFSETS = [0, -4, 4, -8, -12] as const;
const CHROMA_STEPS = [0, 8, 16, 24, 32, 40, 48] as const;
const HUE_COUNT = 12;
const FULL_TURN = Math.PI * 2;
/** LAB distance at which two colors no longer pass for each other, even side by side. */
const MIN_SEPARATION = 20;
/** Hints outline areas in this color, so the highlight keeps clear of it too. */
const HINT_RGB: Rgb = [79, 70, 229];
/** Unpainted areas are white, and the highlight has to stand out from them. */
const PAPER_RGB: Rgb = [255, 255, 255];

/** Colors around 25% gray, plainest first. */
const CANDIDATES: Float32Array[] = LIGHTNESS_OFFSETS.flatMap((offset) =>
  CHROMA_STEPS.flatMap((chroma) =>
    Array.from({ length: chroma === 0 ? 1 : HUE_COUNT }, (_, hue) => {
      const angle = (hue / HUE_COUNT) * FULL_TURN;
      return Float32Array.of(LIGHT_GRAY_LIGHTNESS + offset, chroma * Math.cos(angle), chroma * Math.sin(angle));
    }),
  ),
)
  .filter(([l, a, b]) => isLabInGamut(l, a, b))
  .sort((a, b) => distanceFromGray(a) - distanceFromGray(b));

function distanceFromGray([l, a, b]: Float32Array): number {
  return Math.hypot(l - LIGHT_GRAY_LIGHTNESS, a, b);
}

/** The color nearest 25% gray that cannot be mistaken for any palette color, or the most distinct one available. */
export function pickHighlight(palette: Uint8Array, colorCount: number, extraColors: readonly Rgb[] = []): Rgb {
  const avoid = Array.from({ length: colorCount }, (_, color) => {
    const o = color * RGB_CHANNELS;
    return [palette[o], palette[o + 1], palette[o + 2]] as const;
  }).concat([HINT_RGB, PAPER_RGB, ...extraColors]);
  const avoidLab = new Float32Array(avoid.length * LAB_CHANNELS);
  avoid.forEach(([r, g, b], i) => rgbToLab(r, g, b, avoidLab, i * LAB_CHANNELS));

  let best = CANDIDATES[0];
  let bestSeparationSq = -1;
  for (const candidate of CANDIDATES) {
    let separationSq = Infinity;
    for (let i = 0; i < avoid.length; i++) {
      separationSq = Math.min(separationSq, labDistanceSq(candidate, 0, avoidLab, i * LAB_CHANNELS));
    }
    if (separationSq >= MIN_SEPARATION ** 2) return labToRgb(candidate[0], candidate[1], candidate[2]);
    if (separationSq > bestSeparationSq) {
      best = candidate;
      bestSeparationSq = separationSq;
    }
  }
  return labToRgb(best[0], best[1], best[2]);
}

const cache = new WeakMap<Uint8Array, Rgb>();

/** Highlight for a paint puzzle's selected color, worked out once per palette. */
export function puzzleHighlight({ palette, colorCount }: Pick<Puzzle, 'palette' | 'colorCount'>): Rgb {
  let rgb = cache.get(palette);
  if (!rgb) {
    rgb = pickHighlight(palette, colorCount);
    cache.set(palette, rgb);
  }
  return rgb;
}
