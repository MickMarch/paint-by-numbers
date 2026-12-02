import { materialInfo } from '../engine/materials';
import type { BeadPuzzle, PaintPuzzle, Puzzle } from '../engine/pipeline';
import { BeadSprites, drawBeadBoard } from './beads';
import { drawGlassLayers, isGlass, visibleRadius } from './glass';
import { OUTLINE_COLOR, renderUnderlay, type DisplayState } from './raster';
import { VectorScene } from './vectorScene';

export interface ExportSize {
  id: string;
  label: string;
  /** Pixels along the picture's long side. */
  longSide: number;
}

export const EXPORT_SIZES: readonly ExportSize[] = [
  { id: 'screen', label: 'Phone', longSide: 1080 },
  { id: 'large', label: 'Large', longSide: 2160 },
  { id: 'print', label: 'Print', longSide: 4096 },
];

/** Print resolution used to describe how large each size prints sharply. */
export const PRINT_DPI = 300;
const EXPORT_MIME = 'image/png';
const EXPORT_EXTENSION = '.png';

/** Border thickness as a share of the long side, never thinner than one pixel. */
const BORDER_OF_LONG_SIDE = 0.0006;
const MIN_BORDER_PX = 1;
const LABEL_COLOR = '#55555c';
const LABEL_FONT_FAMILY = 'system-ui, sans-serif';
const LABEL_FONT_TO_RADIUS = 1.1;
/** Numbers smaller than this are unreadable, so tiny areas stay unnumbered at small sizes. */
const MIN_LABEL_PX = 8;
const MAX_LABEL_OF_LONG_SIDE = 0.03;
const UNSAFE_FILE_CHARACTERS = /[\\/:*?"<>|]+/g;
const FALLBACK_FILE_NAME = 'painting';

export function exportDimensions(puzzle: Puzzle, longSide: number): { width: number; height: number } {
  const scale = longSide / Math.max(puzzle.width, puzzle.height);
  return {
    width: Math.max(1, Math.round(puzzle.width * scale)),
    height: Math.max(1, Math.round(puzzle.height * scale)),
  };
}

function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This device cannot draw an image that large.');
  return [canvas, ctx];
}

/**
 * Redraws the vector puzzle at the target size, so borders and numbers stay crisp at any
 * resolution. Numbers are drawn only in puzzle mode, and only when numbered.
 */
export function renderPaintCanvas(
  puzzle: PaintPuzzle,
  state: DisplayState,
  longSide: number,
  numbered = true,
): HTMLCanvasElement {
  const { width, height } = exportDimensions(puzzle, longSide);
  const [canvas, ctx] = createCanvas(width, height);
  const scale = width / puzzle.width;
  const { filled } = state;

  const [underlay, underlayCtx] = createCanvas(puzzle.width, puzzle.height);
  const pixels = underlayCtx.createImageData(puzzle.width, puzzle.height);
  renderUnderlay(puzzle, state, pixels);
  underlayCtx.putImageData(pixels, 0, 0);

  ctx.save();
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(underlay, 0, 0);
  const scene = new VectorScene(puzzle);
  for (const [color, path] of scene.buildFillGroups(state)) {
    ctx.fillStyle = color;
    ctx.fill(path);
  }
  const borders = scene.buildBorderPath(state);
  if (borders) {
    ctx.lineWidth = Math.max(MIN_BORDER_PX, longSide * BORDER_OF_LONG_SIDE) / scale;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.stroke(borders);
  }
  const glass = isGlass(puzzle);
  if (glass) drawGlassLayers(ctx, puzzle, scene);
  ctx.restore();
  if (state.mode !== 'puzzle' || !numbered) return canvas;

  ctx.fillStyle = LABEL_COLOR;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const maxLabel = longSide * MAX_LABEL_OF_LONG_SIDE;
  let currentFontSize = 0;
  for (let region = 0; region < puzzle.regionCount; region++) {
    if (filled[region]) continue;
    const radius = glass ? visibleRadius(puzzle, region) : puzzle.anchorRadius[region];
    const fontSize = Math.round(Math.min(maxLabel, radius * scale * LABEL_FONT_TO_RADIUS));
    if (fontSize < MIN_LABEL_PX) continue;
    if (fontSize !== currentFontSize) {
      ctx.font = `${fontSize}px ${LABEL_FONT_FAMILY}`;
      currentFontSize = fontSize;
    }
    ctx.fillText(
      String(puzzle.regionColor[region] + 1),
      puzzle.anchorX[region] * scale,
      puzzle.anchorY[region] * scale,
    );
  }
  return canvas;
}

function renderBeads(puzzle: BeadPuzzle, filled: Uint8Array, longSide: number): HTMLCanvasElement {
  const { width, height } = exportDimensions(puzzle, longSide);
  const [canvas, ctx] = createCanvas(width, height);
  const cellPx = width / puzzle.width;
  const sprites = new BeadSprites(puzzle.palette, puzzle.colorCount, materialInfo(puzzle.material).id);
  const state: DisplayState = { filled, mode: 'puzzle', highlightColor: null };
  drawBeadBoard(ctx, puzzle, sprites, state, { scale: cellPx, x: 0, y: 0 }, width, height);
  return canvas;
}

/** The painting as it stands: painted areas in color, the rest outlined and numbered. */
export function renderExportImage(puzzle: Puzzle, filled: Uint8Array, longSide: number): Promise<Blob> {
  const canvas =
    puzzle.kind === 'beads'
      ? renderBeads(puzzle, filled, longSide)
      : renderPaintCanvas(puzzle, { filled, mode: 'puzzle', highlightColor: null }, longSide);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('This device could not create the image.'))),
      EXPORT_MIME,
    ),
  );
}

export function exportFileName(name: string): string {
  const safe = name.replace(UNSAFE_FILE_CHARACTERS, ' ').trim() || FALLBACK_FILE_NAME;
  return `${safe}${EXPORT_EXTENSION}`;
}

export function exportFile(blob: Blob, name: string): File {
  return new File([blob], exportFileName(name), { type: EXPORT_MIME });
}
