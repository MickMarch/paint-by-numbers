import { DEFAULT_MATERIAL, type GridMaterial } from '../engine/materials';
import type { BeadPuzzle } from '../engine/pipeline';
import type { ViewTransform } from '../viewport/ViewportController';
import { BOARD_STYLES, drawPiece, rgbString, type BoardStyle, type Rgb } from './pieces';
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

const PEG_COLOR = '#cfcfd8';
const PEG_RADIUS_OF_CELL = 0.14;
const HIGHLIGHT_MIX_TO_WHITE = 0.72;
const WHITE_CHANNEL = 255;
const WHITE_RGB: Rgb = [WHITE_CHANNEL, WHITE_CHANNEL, WHITE_CHANNEL];
const HIGHLIGHT_INSET_OF_CELL = 0.06;
const LABEL_COLOR = '#55555c';
const LABEL_FONT_FAMILY = 'system-ui, sans-serif';
const MIN_LABEL_CELL_PX = 16;
const LABEL_FONT_OF_CELL = 0.42;

function paletteRgb(palette: Uint8Array, color: number): Rgb {
  const o = color * RGB_CHANNELS;
  return [palette[o], palette[o + 1], palette[o + 2]];
}

function spriteSizeIndex(devicePx: number): number {
  const index = SPRITE_SIZES_PX.findIndex((size) => size >= devicePx);
  return index === -1 ? SPRITE_SIZES_PX.length - 1 : index;
}

function highlightRgb(rgb: Rgb): Rgb {
  const toWhite = (channel: number) => Math.round(channel + (WHITE_CHANNEL - channel) * HIGHLIGHT_MIX_TO_WHITE);
  return [toWhite(rgb[0]), toWhite(rgb[1]), toWhite(rgb[2])];
}

/**
 * Pieces of one material in every palette color, rendered lazily at several sizes.
 * Highlighted (selected color) and baseplate variants share the cache.
 */
export class BeadSprites {
  readonly material: GridMaterial;
  readonly board: BoardStyle;
  readonly highlightColors: string[];
  /** Palette colors, then their highlight tints, then the baseplate color. */
  private readonly colors: Rgb[];
  private readonly colorCount: number;
  private readonly cache = new Map<number, HTMLCanvasElement>();

  constructor(palette: Uint8Array, colorCount: number, material: GridMaterial) {
    this.material = material;
    this.board = BOARD_STYLES[material];
    this.colorCount = colorCount;
    const base = Array.from({ length: colorCount }, (_, color) => paletteRgb(palette, color));
    const highlights = base.map(highlightRgb);
    this.colors = [...base, ...highlights, this.board.studRgb ?? WHITE_RGB];
    this.highlightColors = highlights.map(rgbString);
  }

  /** Piece in a palette color, sized for a cell of the given device-pixel width. */
  piece(color: number, devicePx: number): HTMLCanvasElement {
    return this.sprite(color, devicePx);
  }

  /** Empty baseplate stud, tinted when its spot belongs to the selected color. */
  emptyStud(color: number, highlighted: boolean, devicePx: number): HTMLCanvasElement {
    return this.sprite(highlighted ? this.colorCount + color : this.colorCount * 2, devicePx);
  }

  private sprite(index: number, devicePx: number): HTMLCanvasElement {
    const sizeIndex = spriteSizeIndex(devicePx);
    const key = index * SPRITE_SIZES_PX.length + sizeIndex;
    let sprite = this.cache.get(key);
    if (!sprite) {
      const size = SPRITE_SIZES_PX[sizeIndex];
      sprite = document.createElement('canvas');
      sprite.width = size;
      sprite.height = size;
      const ctx = sprite.getContext('2d');
      if (ctx) drawPiece(ctx, this.material, this.colors[index], size);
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

  ctx.fillStyle = sprites.board.color;
  ctx.fillRect(transform.x, transform.y, columns * cellPx, rows * cellPx);

  const cellDevicePx = cellPx * pixelRatio;
  const showPegs = cellDevicePx >= MIN_PEG_CELL_PX && sprites.board.emptySpot === 'peg';
  const showStuds = sprites.board.emptySpot === 'stud';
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
        ctx.drawImage(sprites.piece(color, cellDevicePx), x, y, cellPx, cellPx);
        continue;
      }
      const highlighted = ghostUnplaced || color === state.highlightColor;
      if (showStuds) {
        ctx.drawImage(sprites.emptyStud(color, highlighted, cellDevicePx), x, y, cellPx, cellPx);
      } else if (highlighted) {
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
    new BeadSprites(puzzle.palette, puzzle.colorCount, puzzle.material ?? DEFAULT_MATERIAL),
    state,
    { scale: cellPx, x: 0, y: 0 },
    canvas.width,
    canvas.height,
    1,
    true,
  );
  return canvas;
}
