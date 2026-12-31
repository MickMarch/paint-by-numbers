import type { Puzzle } from '../engine/pipeline';
import { puzzleHighlight } from './highlight';

export type ViewMode = 'puzzle' | 'preview' | 'original';

const RGBA_STRIDE = 4;
const RGB_CHANNELS = 3;
const OPAQUE = 255;

export const OUTLINE_COLOR = '#6e6e76';
export const EMPTY_RGB = [255, 255, 255] as const;

export interface DisplayState {
  filled: Uint8Array;
  mode: ViewMode;
  highlightColor: number | null;
  /** Realistic paintings: palette color + 1 the player put in each area, which may not be the right one. */
  painted?: Uint8Array;
  /** Keeps numbers and outlines on painted areas, so nothing gives away which are right. */
  keepGuides?: boolean;
}

/** Palette color a filled or previewed region shows. */
export function shownColor(puzzle: Puzzle, state: DisplayState, region: number): number {
  return state.painted && state.mode === 'puzzle' ? state.painted[region] - 1 : puzzle.regionColor[region];
}

/** RGB a region shows in the given state. Writes into out to avoid allocation. */
export function regionDisplayRgb(puzzle: Puzzle, state: DisplayState, region: number, out: number[]): void {
  if (state.mode !== 'puzzle' || state.filled[region]) {
    const o = shownColor(puzzle, state, region) * RGB_CHANNELS;
    out[0] = puzzle.palette[o];
    out[1] = puzzle.palette[o + 1];
    out[2] = puzzle.palette[o + 2];
    return;
  }
  const rgb = puzzle.regionColor[region] === state.highlightColor ? puzzleHighlight(puzzle) : EMPTY_RGB;
  out[0] = rgb[0];
  out[1] = rgb[1];
  out[2] = rgb[2];
}

/**
 * Pixel-resolution fill colors drawn beneath the vector layer so anti-aliasing
 * slivers between adjacent vector fills pick up the right color.
 */
export function renderUnderlay(puzzle: Puzzle, state: DisplayState, target: ImageData): void {
  const { labels, regionCount } = puzzle;
  const out = target.data;
  const regionRgb = new Uint8Array(regionCount * RGB_CHANNELS);
  const scratch = [0, 0, 0];
  for (let r = 0; r < regionCount; r++) {
    regionDisplayRgb(puzzle, state, r, scratch);
    regionRgb[r * RGB_CHANNELS] = scratch[0];
    regionRgb[r * RGB_CHANNELS + 1] = scratch[1];
    regionRgb[r * RGB_CHANNELS + 2] = scratch[2];
  }
  for (let p = 0; p < labels.length; p++) {
    const c = labels[p] * RGB_CHANNELS;
    const o = p * RGBA_STRIDE;
    out[o] = regionRgb[c];
    out[o + 1] = regionRgb[c + 1];
    out[o + 2] = regionRgb[c + 2];
    out[o + RGB_CHANNELS] = OPAQUE;
  }
}
