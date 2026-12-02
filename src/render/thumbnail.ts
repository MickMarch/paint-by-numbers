import type { Puzzle } from '../engine/pipeline';
import { renderBeadCanvas } from './beads';
import { renderPaintCanvas } from './exportImage';
import { isGlass } from './glass';

const RGBA_STRIDE = 4;
const RGB_CHANNELS = 3;
const OPAQUE = 255;
const THUMBNAIL_MIME = 'image/png';
const PAPER_RGB = [244, 244, 247] as const;
const OUTLINE_RGB = [188, 188, 196] as const;
/** Bead grids are only a few dozen cells across, so Look thumbnails upscale them to this side. */
const BEAD_THUMBNAIL_SIDE = 240;
const EMPTY_FILL = new Uint8Array(0);

/**
 * Nearest-neighbor render at up to maxSide pixels. With filled omitted every region
 * shows its color; otherwise unfilled regions show as outlined blank paper.
 */
export function renderPuzzleCanvas(puzzle: Puzzle, maxSide: number, filled?: Uint8Array): HTMLCanvasElement {
  if (puzzle.kind === 'beads') return renderBeadCanvas(puzzle, maxSide, filled);
  // Lead lines only exist as vectors, so glass always takes the vector path.
  if (isGlass(puzzle)) {
    const state = filled
      ? { filled, mode: 'puzzle' as const, highlightColor: null }
      : { filled: EMPTY_FILL, mode: 'preview' as const, highlightColor: null };
    return renderPaintCanvas(puzzle, state, Math.min(maxSide, Math.max(puzzle.width, puzzle.height)), false);
  }
  const scale = Math.min(1, maxSide / Math.max(puzzle.width, puzzle.height));
  const width = Math.max(1, Math.round(puzzle.width * scale));
  const height = Math.max(1, Math.round(puzzle.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const sampleX = new Int32Array(width);
  const sampleY = new Int32Array(height);
  for (let x = 0; x < width; x++) sampleX[x] = Math.min(puzzle.width - 1, Math.floor(x / scale));
  for (let y = 0; y < height; y++) sampleY[y] = Math.min(puzzle.height - 1, Math.floor(y / scale));
  const regionAt = (x: number, y: number) => puzzle.labels[sampleY[y] * puzzle.width + sampleX[x]];

  const image = ctx.createImageData(width, height);
  const out = image.data;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const region = regionAt(x, y);
      const o = (y * width + x) * RGBA_STRIDE;
      let r: number;
      let g: number;
      let b: number;
      if (!filled || filled[region]) {
        const c = puzzle.regionColor[region] * RGB_CHANNELS;
        r = puzzle.palette[c];
        g = puzzle.palette[c + 1];
        b = puzzle.palette[c + 2];
      } else {
        const onEdge =
          (x < width - 1 && regionAt(x + 1, y) !== region) || (y < height - 1 && regionAt(x, y + 1) !== region);
        [r, g, b] = onEdge ? OUTLINE_RGB : PAPER_RGB;
      }
      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = b;
      out[o + RGB_CHANNELS] = OPAQUE;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Flat-color render of a finished puzzle as a data URL. */
export function renderPuzzleThumbnail(puzzle: Puzzle): string {
  const side = puzzle.kind === 'beads' ? BEAD_THUMBNAIL_SIDE : Math.max(puzzle.width, puzzle.height);
  return renderPuzzleCanvas(puzzle, side).toDataURL(THUMBNAIL_MIME);
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, THUMBNAIL_MIME));
}
