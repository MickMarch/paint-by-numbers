import { LAB_CHANNELS, isLabInGamut, labToRgb, rgbToLab } from './color';

/**
 * Surprise colors keep every palette color's lightness and give it a new hue from a
 * random theme, so the painting reads the same in grayscale but looks new in color.
 */
export interface SurpriseTheme {
  id: string;
  label: string;
  /** LCh hues in degrees. */
  hues: readonly number[];
  /** Share of the most vivid displayable chroma at each color's lightness, 0..1. */
  vividness: number;
}

export const SURPRISE_THEMES: readonly SurpriseTheme[] = [
  { id: 'neon', label: 'Neon', hues: [330, 200, 130, 95, 285], vividness: 1 },
  { id: 'candy', label: 'Candy', hues: [355, 25, 160, 220, 300], vividness: 0.55 },
  { id: 'sunset', label: 'Sunset', hues: [325, 350, 15, 45, 75], vividness: 0.9 },
  { id: 'ocean', label: 'Ocean', hues: [175, 200, 230, 255, 150], vividness: 0.8 },
  { id: 'jungle', label: 'Jungle', hues: [105, 135, 160, 70, 40], vividness: 0.75 },
  { id: 'jewel', label: 'Jewel', hues: [305, 265, 165, 15, 340], vividness: 0.85 },
];

const RGB_CHANNELS = 3;
const DEGREES_TO_RADIANS = Math.PI / 180;
/** Random hue offset either side of a theme hue, so repeated hues are not identical. */
const HUE_JITTER_DEGREES = 10;
/** Above any displayable LAB chroma. */
const CHROMA_SEARCH_MAX = 160;
const CHROMA_SEARCH_STEPS = 16;

export function surpriseTheme(id: string | undefined): SurpriseTheme | null {
  return SURPRISE_THEMES.find((theme) => theme.id === id) ?? null;
}

function maxChroma(lightness: number, hueRadians: number): number {
  const cos = Math.cos(hueRadians);
  const sin = Math.sin(hueRadians);
  let low = 0;
  let high = CHROMA_SEARCH_MAX;
  for (let step = 0; step < CHROMA_SEARCH_STEPS; step++) {
    const mid = (low + high) / 2;
    if (isLabInGamut(lightness, mid * cos, mid * sin)) low = mid;
    else high = mid;
  }
  return low;
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Recolors a palette with a theme. Colors are visited from dark to light and take the
 * theme's hues in turn, so colors close in lightness always land on different hues.
 */
export function surprisePalette(
  palette: Uint8Array,
  colorCount: number,
  theme: SurpriseTheme,
  random: () => number = Math.random,
): Uint8Array {
  const lightness = new Float32Array(colorCount);
  const lab = new Float32Array(LAB_CHANNELS);
  for (let color = 0; color < colorCount; color++) {
    const o = color * RGB_CHANNELS;
    rgbToLab(palette[o], palette[o + 1], palette[o + 2], lab, 0);
    lightness[color] = lab[0];
  }

  const hues = shuffled(theme.hues, random);
  const byLightness = Array.from({ length: colorCount }, (_, color) => color).sort(
    (a, b) => lightness[a] - lightness[b],
  );
  const result = new Uint8Array(colorCount * RGB_CHANNELS);
  byLightness.forEach((color, rank) => {
    const jitter = (random() * 2 - 1) * HUE_JITTER_DEGREES;
    const hue = (hues[rank % hues.length] + jitter) * DEGREES_TO_RADIANS;
    const l = lightness[color];
    const chroma = maxChroma(l, hue) * theme.vividness;
    result.set(labToRgb(l, chroma * Math.cos(hue), chroma * Math.sin(hue)), color * RGB_CHANNELS);
  });
  return result;
}

export function randomSurpriseTheme(random: () => number = Math.random): SurpriseTheme {
  return SURPRISE_THEMES[Math.floor(random() * SURPRISE_THEMES.length)];
}
