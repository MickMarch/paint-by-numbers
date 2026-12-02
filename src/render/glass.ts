import type { PaintPuzzle } from '../engine/pipeline';
import type { VectorScene } from './vectorScene';

const LEAD_COLOR = '#1f2024';
/** A thin light line along each lead reads as the rounded top of the metal. */
const LEAD_SHINE_COLOR = 'rgb(255 255 255 / 0.1)';
const LEAD_SHINE_OF_WIDTH = 0.3;
const HALF = 0.5;

/** Mid gray leaves colors unchanged under overlay blending, so only the noise shows. */
const SHEEN_MID = 128;
const SHEEN_ALPHA = 0.32;
const SHEEN_BLEND: GlobalCompositeOperation = 'overlay';
/** Soft noise layers as [cells along the long side, strength 0..1]: broad ripples, then fine seeds. */
const SHEEN_LAYERS: readonly (readonly [number, number])[] = [
  [6, 0.9],
  [22, 0.55],
  [90, 0.3],
];
const SHEEN_MAX_SIDE = 512;
const RGBA_STRIDE = 4;
const OPAQUE = 255;
const CHANNEL_MAX = 255;
/** Fixed seed so the same painting always gets the same glass texture. */
const SHEEN_SEED = 0x51a7e;
const LCG_MULTIPLIER = 1664525;
const LCG_INCREMENT = 1013904223;
const UINT32_RANGE = 2 ** 32;

export function isGlass(puzzle: PaintPuzzle): boolean {
  return puzzle.kind === 'glass' && (puzzle.leadWidth ?? 0) > 0;
}

/** Radius of glass left visible around a region's number once half of each lead covers its edge. */
export function visibleRadius(puzzle: PaintPuzzle, region: number): number {
  return puzzle.anchorRadius[region] - (puzzle.leadWidth ?? 0) * HALF;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, LCG_MULTIPLIER) + LCG_INCREMENT) >>> 0;
    return state / UINT32_RANGE;
  };
}

const sheenCache = new WeakMap<PaintPuzzle, HTMLCanvasElement>();

/** Gray noise texture that gives flat colors the ripples and seeds of cathedral glass. */
function glassSheen(puzzle: PaintPuzzle): HTMLCanvasElement {
  const cached = sheenCache.get(puzzle);
  if (cached) return cached;
  const scale = Math.min(1, SHEEN_MAX_SIDE / Math.max(puzzle.width, puzzle.height));
  const width = Math.max(1, Math.round(puzzle.width * scale));
  const height = Math.max(1, Math.round(puzzle.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = `rgb(${SHEEN_MID} ${SHEEN_MID} ${SHEEN_MID})`;
  ctx.fillRect(0, 0, width, height);

  const random = seededRandom(SHEEN_SEED);
  const longSide = Math.max(width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  for (const [cellsAlongLongSide, strength] of SHEEN_LAYERS) {
    const columns = Math.max(2, Math.round((cellsAlongLongSide * width) / longSide));
    const rows = Math.max(2, Math.round((cellsAlongLongSide * height) / longSide));
    const noise = document.createElement('canvas');
    noise.width = columns;
    noise.height = rows;
    const noiseCtx = noise.getContext('2d');
    if (!noiseCtx) continue;
    const pixels = noiseCtx.createImageData(columns, rows);
    for (let i = 0; i < columns * rows; i++) {
      const value = random() * CHANNEL_MAX;
      const o = i * RGBA_STRIDE;
      pixels.data[o] = value;
      pixels.data[o + 1] = value;
      pixels.data[o + 2] = value;
      pixels.data[o + 3] = OPAQUE;
    }
    noiseCtx.putImageData(pixels, 0, 0);
    // Upscaling a tiny random image with smoothing gives soft, blobby value noise.
    ctx.globalAlpha = strength * HALF;
    ctx.drawImage(noise, 0, 0, width, height);
  }
  ctx.globalAlpha = 1;
  sheenCache.set(puzzle, canvas);
  return canvas;
}

/**
 * Draws the glass texture and lead lines over already filled regions. The context
 * must be in image coordinates.
 */
export function drawGlassLayers(ctx: CanvasRenderingContext2D, puzzle: PaintPuzzle, scene: VectorScene): void {
  const leadWidth = puzzle.leadWidth ?? 0;
  ctx.save();
  ctx.globalCompositeOperation = SHEEN_BLEND;
  ctx.globalAlpha = SHEEN_ALPHA;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(glassSheen(puzzle), 0, 0, puzzle.width, puzzle.height);
  ctx.restore();

  const lead = scene.leadPath();
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = LEAD_COLOR;
  ctx.lineWidth = leadWidth;
  ctx.stroke(lead);
  ctx.strokeRect(0, 0, puzzle.width, puzzle.height);
  ctx.strokeStyle = LEAD_SHINE_COLOR;
  ctx.lineWidth = leadWidth * LEAD_SHINE_OF_WIDTH;
  ctx.stroke(lead);
  ctx.restore();
}
