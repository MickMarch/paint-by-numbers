import type { BeadPuzzle } from '../engine/pipeline';
import type { ViewTransform } from '../viewport/ViewportController';
import type { DisplayState } from './raster';

const RGB_CHANNELS = 3;
const HALF = 0.5;
const FULL_TURN = Math.PI * 2;

/**
 * Device-pixel sizes each bead is rendered at, on first use. The board draws the smallest
 * one at least as large as a cell, so beads stay shaded and sharp at every zoom level.
 */
const SPRITE_SIZES_PX = [4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256, 320] as const;
/** Pegs are left out once they would be smaller than a device pixel or so. */
const MIN_PEG_CELL_PX = 5;
/** Thumbnails render at least this many px per bead, then display scaled down with smoothing. */
const MIN_THUMBNAIL_CELL_PX = 8;

export const BOARD_COLOR = '#fbfbfd';
const PEG_COLOR = '#cfcfd8';
const PEG_RADIUS_OF_CELL = 0.14;
const HIGHLIGHT_MIX_TO_WHITE = 0.72;
const HIGHLIGHT_INSET_OF_CELL = 0.06;
const LABEL_COLOR = '#55555c';
const LABEL_FONT_FAMILY = 'system-ui, sans-serif';
const MIN_LABEL_CELL_PX = 16;
const LABEL_FONT_OF_CELL = 0.42;

/** Pearl geometry and light, as fractions of the sprite or bead radius. */
const PEARL = {
  /** Leaves room inside the cell for the drop shadow, cast down and right away from the light. */
  radiusOfSprite: 0.41,
  shadowAlpha: 0.4,
  shadowBlur: 0.16,
  shadowOffsetX: 0.06,
  shadowOffsetY: 0.12,
  lightOffset: -0.38,
  lightInnerRadius: 0.08,
  lightOuterRadius: 1.45,
  lightMix: 0.5,
  midStop: 0.45,
  shadeMix: 0.5,
  glossX: -0.36,
  glossY: -0.42,
  glossRadiusX: 0.3,
  glossRadiusY: 0.18,
  glossRotation: -0.6,
  glossAlpha: 0.8,
} as const;

type Rgb = readonly [number, number, number];
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

function rgbString(rgb: Rgb): string {
  return `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`;
}

function mix(from: Rgb, to: Rgb, amount: number): string {
  const channel = (i: number) => Math.round(from[i] + (to[i] - from[i]) * amount);
  return `rgb(${channel(0)} ${channel(1)} ${channel(2)})`;
}

function paletteRgb(palette: Uint8Array, color: number): Rgb {
  const o = color * RGB_CHANNELS;
  return [palette[o], palette[o + 1], palette[o + 2]];
}

function drawPearl(ctx: CanvasRenderingContext2D, rgb: Rgb, size: number): void {
  const center = size * HALF;
  const radius = size * PEARL.radiusOfSprite;

  const lightX = center + radius * PEARL.lightOffset;
  const lightY = center + radius * PEARL.lightOffset;
  const body = ctx.createRadialGradient(
    lightX,
    lightY,
    radius * PEARL.lightInnerRadius,
    lightX,
    lightY,
    radius * PEARL.lightOuterRadius,
  );
  body.addColorStop(0, mix(rgb, WHITE, PEARL.lightMix));
  body.addColorStop(PEARL.midStop, rgbString(rgb));
  body.addColorStop(1, mix(rgb, BLACK, PEARL.shadeMix));
  ctx.fillStyle = body;
  ctx.shadowColor = `rgb(0 0 0 / ${PEARL.shadowAlpha})`;
  ctx.shadowBlur = radius * PEARL.shadowBlur;
  ctx.shadowOffsetX = radius * PEARL.shadowOffsetX;
  ctx.shadowOffsetY = radius * PEARL.shadowOffsetY;
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, FULL_TURN);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  const glossX = center + radius * PEARL.glossX;
  const glossY = center + radius * PEARL.glossY;
  const gloss = ctx.createRadialGradient(glossX, glossY, 0, glossX, glossY, radius * PEARL.glossRadiusX);
  gloss.addColorStop(0, `rgb(255 255 255 / ${PEARL.glossAlpha})`);
  gloss.addColorStop(1, 'rgb(255 255 255 / 0)');
  ctx.fillStyle = gloss;
  ctx.beginPath();
  ctx.ellipse(
    glossX,
    glossY,
    radius * PEARL.glossRadiusX,
    radius * PEARL.glossRadiusY,
    PEARL.glossRotation,
    0,
    FULL_TURN,
  );
  ctx.fill();
}

function spriteSizeIndex(devicePx: number): number {
  const index = SPRITE_SIZES_PX.findIndex((size) => size >= devicePx);
  return index === -1 ? SPRITE_SIZES_PX.length - 1 : index;
}

/** Shaded beads per palette color at several sizes, rendered lazily, plus highlight colors. */
export class BeadSprites {
  readonly highlightColors: string[];
  private readonly colors: Rgb[];
  private readonly cache = new Map<number, HTMLCanvasElement>();

  constructor(palette: Uint8Array, colorCount: number) {
    this.colors = Array.from({ length: colorCount }, (_, color) => paletteRgb(palette, color));
    this.highlightColors = this.colors.map((rgb) => mix(rgb, WHITE, HIGHLIGHT_MIX_TO_WHITE));
  }

  /** Bead sprite for a color, sized for a cell of the given device-pixel width. */
  get(color: number, devicePx: number): HTMLCanvasElement {
    const sizeIndex = spriteSizeIndex(devicePx);
    const key = color * SPRITE_SIZES_PX.length + sizeIndex;
    let sprite = this.cache.get(key);
    if (!sprite) {
      const size = SPRITE_SIZES_PX[sizeIndex];
      sprite = document.createElement('canvas');
      sprite.width = size;
      sprite.height = size;
      const ctx = sprite.getContext('2d');
      if (ctx) drawPearl(ctx, this.colors[color], size);
      this.cache.set(key, sprite);
    }
    return sprite;
  }
}

/**
 * Draws the visible part of a bead board in screen space: placed beads, empty pegs,
 * tinted cells for the selected color and numbers once cells are large enough.
 */
export function drawBeadBoard(
  ctx: CanvasRenderingContext2D,
  puzzle: BeadPuzzle,
  sprites: BeadSprites,
  state: DisplayState,
  transform: ViewTransform,
  viewWidth: number,
  viewHeight: number,
  /** Device pixels per CSS pixel of the target canvas, used to pick sprite sizes. */
  pixelRatio = 1,
  /** Shows every unplaced bead as a faded square of its color, so thumbnails stay recognizable. */
  ghostUnplaced = false,
): void {
  const { width: columns, height: rows, regionColor } = puzzle;
  const cellPx = transform.scale;
  const firstColumn = Math.max(0, Math.floor(-transform.x / cellPx));
  const lastColumn = Math.min(columns - 1, Math.floor((viewWidth - transform.x) / cellPx));
  const firstRow = Math.max(0, Math.floor(-transform.y / cellPx));
  const lastRow = Math.min(rows - 1, Math.floor((viewHeight - transform.y) / cellPx));
  if (firstColumn > lastColumn || firstRow > lastRow) return;

  ctx.fillStyle = BOARD_COLOR;
  ctx.fillRect(transform.x, transform.y, columns * cellPx, rows * cellPx);

  const cellDevicePx = cellPx * pixelRatio;
  const showPegs = cellDevicePx >= MIN_PEG_CELL_PX;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const showAll = state.mode !== 'puzzle';
  const pegRadius = cellPx * PEG_RADIUS_OF_CELL;
  const inset = cellPx * HIGHLIGHT_INSET_OF_CELL;
  const showLabels = !showAll && cellPx >= MIN_LABEL_CELL_PX;
  const unplaced: number[] = [];

  for (let row = firstRow; row <= lastRow; row++) {
    const y = transform.y + row * cellPx;
    for (let column = firstColumn; column <= lastColumn; column++) {
      const cell = row * columns + column;
      const color = regionColor[cell];
      const x = transform.x + column * cellPx;
      if (showAll || state.filled[cell]) {
        ctx.drawImage(sprites.get(color, cellDevicePx), x, y, cellPx, cellPx);
        continue;
      }
      if (ghostUnplaced || color === state.highlightColor) {
        ctx.fillStyle = sprites.highlightColors[color];
        ctx.fillRect(x + inset, y + inset, cellPx - inset * 2, cellPx - inset * 2);
      }
      // Numbers take the peg's place once cells are large enough to show them.
      if (showPegs && !showLabels) {
        ctx.fillStyle = PEG_COLOR;
        ctx.beginPath();
        ctx.arc(x + cellPx * HALF, y + cellPx * HALF, pegRadius, 0, FULL_TURN);
        ctx.fill();
      }
      if (showLabels) unplaced.push(cell);
    }
  }

  if (unplaced.length === 0) return;
  ctx.fillStyle = LABEL_COLOR;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${Math.round(cellPx * LABEL_FONT_OF_CELL)}px ${LABEL_FONT_FAMILY}`;
  for (const cell of unplaced) {
    const x = transform.x + ((cell % columns) + HALF) * cellPx;
    const y = transform.y + (Math.floor(cell / columns) + HALF) * cellPx;
    ctx.fillText(String(regionColor[cell] + 1), x, y);
  }
}

/** Whole board at a fixed size, for gallery and Look thumbnails. */
export function renderBeadCanvas(puzzle: BeadPuzzle, maxSide: number, filled?: Uint8Array): HTMLCanvasElement {
  const cellPx = Math.max(MIN_THUMBNAIL_CELL_PX, Math.floor(maxSide / Math.max(puzzle.width, puzzle.height)));
  const canvas = document.createElement('canvas');
  canvas.width = puzzle.width * cellPx;
  canvas.height = puzzle.height * cellPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const state: DisplayState = {
    filled: filled ?? new Uint8Array(0),
    mode: filled ? 'puzzle' : 'preview',
    highlightColor: null,
  };
  drawBeadBoard(
    ctx,
    puzzle,
    new BeadSprites(puzzle.palette, puzzle.colorCount),
    state,
    { scale: cellPx, x: 0, y: 0 },
    canvas.width,
    canvas.height,
    1,
    true,
  );
  return canvas;
}
