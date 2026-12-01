import type { BeadPuzzle } from '../engine/pipeline';
import type { ViewTransform } from '../viewport/ViewportController';
import type { DisplayState } from './raster';

const RGB_CHANNELS = 3;
const HALF = 0.5;
const FULL_TURN = Math.PI * 2;

/** Sprites are drawn once per color at this size and scaled onto the board. */
const SPRITE_PX = 96;
/** Below this on-screen cell size beads are drawn as flat squares; the shading is invisible anyway. */
const MIN_SHADED_CELL_PX = 6;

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
  radiusOfSprite: 0.45,
  shadowOffset: 0.06,
  shadowAlpha: 0.28,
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

function drawPearl(ctx: CanvasRenderingContext2D, rgb: Rgb): void {
  const center = SPRITE_PX * HALF;
  const radius = SPRITE_PX * PEARL.radiusOfSprite;

  const shadowCenter = center + radius * PEARL.shadowOffset;
  const shadow = ctx.createRadialGradient(
    shadowCenter,
    shadowCenter + radius * PEARL.shadowOffset,
    radius * HALF,
    shadowCenter,
    shadowCenter,
    center,
  );
  shadow.addColorStop(0, `rgb(0 0 0 / ${PEARL.shadowAlpha})`);
  shadow.addColorStop(1, 'rgb(0 0 0 / 0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(0, 0, SPRITE_PX, SPRITE_PX);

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
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, FULL_TURN);
  ctx.fill();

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

/** Pre-rendered shaded bead per palette color, plus flat and highlight colors. */
export class BeadSprites {
  readonly sprites: HTMLCanvasElement[];
  readonly flatColors: string[];
  readonly highlightColors: string[];

  constructor(palette: Uint8Array, colorCount: number) {
    this.sprites = [];
    this.flatColors = [];
    this.highlightColors = [];
    for (let color = 0; color < colorCount; color++) {
      const rgb = paletteRgb(palette, color);
      const sprite = document.createElement('canvas');
      sprite.width = SPRITE_PX;
      sprite.height = SPRITE_PX;
      const ctx = sprite.getContext('2d');
      if (ctx) drawPearl(ctx, rgb);
      this.sprites.push(sprite);
      this.flatColors.push(rgbString(rgb));
      this.highlightColors.push(mix(rgb, WHITE, HIGHLIGHT_MIX_TO_WHITE));
    }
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

  const shaded = cellPx >= MIN_SHADED_CELL_PX;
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
        if (shaded) {
          ctx.drawImage(sprites.sprites[color], x, y, cellPx, cellPx);
        } else {
          ctx.fillStyle = sprites.flatColors[color];
          ctx.fillRect(x, y, cellPx, cellPx);
        }
        continue;
      }
      if (ghostUnplaced || color === state.highlightColor) {
        ctx.fillStyle = sprites.highlightColors[color];
        ctx.fillRect(x + inset, y + inset, cellPx - inset * 2, cellPx - inset * 2);
      }
      // Numbers take the peg's place once cells are large enough to show them.
      if (shaded && !showLabels) {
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
  const cellPx = Math.max(1, Math.floor(maxSide / Math.max(puzzle.width, puzzle.height)));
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
    true,
  );
  return canvas;
}
