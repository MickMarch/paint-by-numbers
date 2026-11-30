import type { Puzzle } from '../engine/pipeline';

const RGBA_STRIDE = 4;
const RGB_CHANNELS = 3;
const OPAQUE = 255;
const THUMBNAIL_MIME = 'image/png';

/** Flat-color render of a finished puzzle as a data URL. */
export function renderPuzzleThumbnail(puzzle: Puzzle): string {
  const canvas = document.createElement('canvas');
  canvas.width = puzzle.width;
  canvas.height = puzzle.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const image = ctx.createImageData(puzzle.width, puzzle.height);
  const out = image.data;
  for (let p = 0; p < puzzle.labels.length; p++) {
    const c = puzzle.regionColor[puzzle.labels[p]] * RGB_CHANNELS;
    const o = p * RGBA_STRIDE;
    out[o] = puzzle.palette[c];
    out[o + 1] = puzzle.palette[c + 1];
    out[o + 2] = puzzle.palette[c + 2];
    out[o + RGB_CHANNELS] = OPAQUE;
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL(THUMBNAIL_MIME);
}
