import { LAB_CHANNELS, isLabInGamut, labDistanceSq, labToRgb, rgbToLab } from '../engine/color';
import type { Puzzle } from '../engine/pipeline';
import type { Rgb } from './pieces';

const RGB_CHANNELS = 3;
/** LAB lightness of 10% gray. */
const LIGHT_GRAY_LIGHTNESS = 91.3;
const LIGHTNESS_OFFSETS = [0, -3, 3, -6, -10] as const;
const CHROMA_STEPS = [0, 4, 8, 12, 16, 24, 32] as const;
const HUE_COUNT = 12;
const FULL_TURN = Math.PI * 2;
/** LAB distance at which two colors no longer pass for each other, even side by side. */
const MIN_SEPARATION = 11;
/** Empty areas may sit closer, since the highlight is meant to be a faint shade of them. */
const MIN_EMPTY_SEPARATION = 8;
/** Hints outline areas in this color, so the highlight keeps clear of it too. */
const HINT_RGB: Rgb = [79, 70, 229];
/** Unpainted areas are white, and the highlight has to show against them. */
const PAPER_RGB: Rgb = [255, 255, 255];

/** Colors around 10% gray, plainest first. */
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

/** The color nearest 10% gray that cannot be mistaken for any palette color, or the most distinct one available. */
export function pickHighlight(palette: Uint8Array, colorCount: number, emptyColors: readonly Rgb[] = []): Rgb {
  const paletteColors = Array.from({ length: colorCount }, (_, color): Rgb => {
    const o = color * RGB_CHANNELS;
    return [palette[o], palette[o + 1], palette[o + 2]];
  });
  const avoid = [
    ...[...paletteColors, HINT_RGB].map((rgb) => ({ lab: toLab(rgb), minimum: MIN_SEPARATION })),
    ...[PAPER_RGB, ...emptyColors].map((rgb) => ({ lab: toLab(rgb), minimum: MIN_EMPTY_SEPARATION })),
  ];

  let best = CANDIDATES[0];
  let bestClearance = -Infinity;
  for (const candidate of CANDIDATES) {
    // Distance beyond the minimum to whichever color is closest to being confused with this one.
    let clearance = Infinity;
    for (const { lab, minimum } of avoid) {
      clearance = Math.min(clearance, Math.sqrt(labDistanceSq(candidate, 0, lab, 0)) - minimum);
    }
    if (clearance > bestClearance) {
      best = candidate;
      bestClearance = clearance;
    }
    if (clearance >= 0) break;
  }
  return labToRgb(best[0], best[1], best[2]);
}

function toLab([r, g, b]: Rgb): Float32Array {
  const lab = new Float32Array(LAB_CHANNELS);
  rgbToLab(r, g, b, lab, 0);
  return lab;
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
