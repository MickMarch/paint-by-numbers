import { materialInfo, type GridMaterial } from '../engine/materials';
import type { BeadPuzzle } from '../engine/pipeline';
import type { ViewTransform } from '../viewport/ViewportController';
import {
  boardRgb,
  boardStyle,
  CELL_SIDES,
  drawFringe,
  drawPiece,
  mix,
  PIECE_SHAPES,
  rgbString,
  type BoardStyle,
  type PieceShape,
  type Rgb,
} from './pieces';
import { contrastingText, textOn } from './colorUtils';
import { pickHighlight } from './highlight';
import { shownColor, type DisplayState } from './raster';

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
const HOLE_COLOR = 'rgb(110 88 56 / 0.4)';
const HOLE_SIDE_OF_CELL = 0.42;
/** Column and row steps toward each cell side, clockwise from the top, matching CELL_SIDES. */
const SIDE_STEPS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
/** Sprite kinds: the piece itself, then one fringe per side. */
const BODY_KIND = 0;
const SPRITE_KINDS = 1 + CELL_SIDES;
/** Hash multipliers that pick a tuft variant per cell without visible repeats. */
const VARIANT_HASH_X = 73856093;
const VARIANT_HASH_Y = 19349663;
const GHOST_MIX_TO_WHITE = 0.72;
const WHITE_CHANNEL = 255;
const WHITE_RGB: Rgb = [WHITE_CHANNEL, WHITE_CHANNEL, WHITE_CHANNEL];
const BLACK_RGB: Rgb = [0, 0, 0];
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

function cellVariant(column: number, row: number, variants: number): number {
  return variants === 1 ? 0 : ((Math.imul(column, VARIANT_HASH_X) ^ Math.imul(row, VARIANT_HASH_Y)) >>> 0) % variants;
}

function ghostRgb(rgb: Rgb): Rgb {
  const toWhite = (channel: number) => Math.round(channel + (WHITE_CHANNEL - channel) * GHOST_MIX_TO_WHITE);
  return [toWhite(rgb[0]), toWhite(rgb[1]), toWhite(rgb[2])];
}

/**
 * Pieces of one material in every palette color, rendered lazily at several sizes.
 * Highlighted (selected color), ghost and baseplate variants share the cache.
 */
export class BeadSprites {
  readonly material: GridMaterial;
  readonly board: BoardStyle;
  /** Pale tint per palette color, marking unplaced spots in thumbnails. */
  readonly ghostColors: string[];
  /** Marks the selected color's spots without passing for any palette color or the board. */
  readonly highlight: Rgb;
  /** Flat backing under each placed cell, for materials with one. */
  readonly backingColors: string[] | null;
  readonly shape: PieceShape;
  /** Palette colors, then their ghost tints, then the baseplate color and the highlight. */
  private readonly colors: Rgb[];
  private readonly colorCount: number;
  private readonly cache = new Map<number, HTMLCanvasElement>();

  /** Sprites for a painting's own material and board color. */
  static forPuzzle(puzzle: BeadPuzzle): BeadSprites {
    return new BeadSprites(puzzle.palette, puzzle.colorCount, materialInfo(puzzle.material).id, puzzle.boardColor);
  }

  constructor(palette: Uint8Array, colorCount: number, material: GridMaterial, boardColor?: string) {
    this.material = material;
    this.board = boardStyle(material, boardColor);
    this.shape = PIECE_SHAPES[material];
    this.colorCount = colorCount;
    const base = Array.from({ length: colorCount }, (_, color) => paletteRgb(palette, color));
    const ghosts = base.map(ghostRgb);
    const studRgb = this.board.studRgb ?? WHITE_RGB;
    this.highlight = pickHighlight(palette, colorCount, [boardRgb(material, boardColor), studRgb]);
    this.colors = [...base, ...ghosts, studRgb, this.highlight];
    this.ghostColors = ghosts.map(rgbString);
    const { backingShade } = this.shape;
    this.backingColors = backingShade === undefined ? null : base.map((rgb) => mix(rgb, BLACK_RGB, backingShade));
  }

  /** Piece in a palette color, sized for a cell of the given device-pixel width and spread wide. */
  piece(color: number, devicePx: number, variant = 0): HTMLCanvasElement {
    return this.sprite(color, devicePx, variant, BODY_KIND);
  }

  /** Loose strands a piece spills over an empty neighbor, fringeSpread cells wide. */
  fringe(color: number, devicePx: number, variant: number, side: number): HTMLCanvasElement {
    return this.sprite(color, devicePx, variant, BODY_KIND + 1 + side);
  }

  /** Empty baseplate stud. */
  emptyStud(devicePx: number): HTMLCanvasElement {
    return this.sprite(this.colorCount * 2, devicePx, 0, BODY_KIND);
  }

  /** Empty stud on a spot of the selected color. */
  highlightedStud(devicePx: number): HTMLCanvasElement {
    return this.sprite(this.colorCount * 2 + 1, devicePx, 0, BODY_KIND);
  }

  /** Empty stud tinted with the color that belongs there. */
  ghostStud(color: number, devicePx: number): HTMLCanvasElement {
    return this.sprite(this.colorCount + color, devicePx, 0, BODY_KIND);
  }

  private sprite(index: number, devicePx: number, variant: number, kind: number): HTMLCanvasElement {
    const sizeIndex = spriteSizeIndex(devicePx);
    const key = ((index * this.shape.variants + variant) * SPRITE_KINDS + kind) * SPRITE_SIZES_PX.length + sizeIndex;
    let sprite = this.cache.get(key);
    if (!sprite) {
      const isBody = kind === BODY_KIND;
      const spread = isBody ? this.shape.spread : (this.shape.fringeSpread ?? 1);
      const size = Math.ceil(SPRITE_SIZES_PX[sizeIndex] * spread);
      sprite = document.createElement('canvas');
      sprite.width = size;
      sprite.height = size;
      const ctx = sprite.getContext('2d');
      if (ctx && isBody) drawPiece(ctx, this.material, this.colors[index], size, variant);
      else if (ctx) drawFringe(ctx, this.material, this.colors[index], size, variant, kind - BODY_KIND - 1);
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
  const { emptySpot } = sprites.board;
  const showSpots = cellDevicePx >= MIN_PEG_CELL_PX && (emptySpot === 'peg' || emptySpot === 'hole');
  const showStuds = emptySpot === 'stud';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const showAll = state.mode !== 'puzzle';
  const isPlaced = (cell: number) => showAll || state.filled[cell] === 1;
  const pegRadius = cellPx * PEG_RADIUS_OF_CELL;
  const holeSide = cellPx * HOLE_SIDE_OF_CELL;
  const inset = cellPx * HIGHLIGHT_INSET_OF_CELL;
  const showLabels = !showAll && cellPx >= MIN_LABEL_CELL_PX;
  const highlightStyle = rgbString(sprites.highlight);
  const highlightText = textOn(sprites.highlight);
  const labels: { cell: number; color: string }[] = [];

  for (let row = firstRow; row <= lastRow; row++) {
    const y = transform.y + row * cellPx;
    for (let column = firstColumn; column <= lastColumn; column++) {
      const cell = row * columns + column;
      if (isPlaced(cell)) {
        if (showLabels && state.keepGuides) {
          labels.push({ cell, color: contrastingText(puzzle.palette, shownColor(puzzle, state, cell)) });
        }
        continue;
      }
      const color = regionColor[cell];
      const x = transform.x + column * cellPx;
      const highlighted = !ghostUnplaced && color === state.highlightColor;
      if (showStuds) {
        const stud = ghostUnplaced
          ? sprites.ghostStud(color, cellDevicePx)
          : highlighted
            ? sprites.highlightedStud(cellDevicePx)
            : sprites.emptyStud(cellDevicePx);
        ctx.drawImage(stud, x, y, cellPx, cellPx);
      } else if (ghostUnplaced || highlighted) {
        ctx.fillStyle = ghostUnplaced ? sprites.ghostColors[color] : highlightStyle;
        ctx.fillRect(x + inset, y + inset, cellPx - inset * 2, cellPx - inset * 2);
      }
      // Numbers take the peg's or hole's place once cells are large enough to show them.
      if (showSpots && !showLabels && emptySpot === 'hole') {
        ctx.fillStyle = HOLE_COLOR;
        ctx.fillRect(x + (cellPx - holeSide) * HALF, y + (cellPx - holeSide) * HALF, holeSide, holeSide);
      } else if (showSpots && !showLabels) {
        ctx.fillStyle = PEG_COLOR;
        ctx.beginPath();
        ctx.arc(x + cellPx * HALF, y + cellPx * HALF, pegRadius, 0, FULL_TURN);
        ctx.fill();
      }
      if (showLabels) labels.push({ cell, color: highlighted ? highlightText : LABEL_COLOR });
    }
  }

  // Pieces go over every empty spot so spreading ones can cover them, including pieces just
  // off screen. Fringes come last, spilling only over empty neighbors and the picture's edge.
  const { spread, variants, fringeSpread } = sprites.shape;
  const reach = Math.ceil((Math.max(spread, fringeSpread ?? 1) - 1) * HALF);
  const fromRow = Math.max(0, firstRow - reach);
  const toRow = Math.min(rows - 1, lastRow + reach);
  const fromColumn = Math.max(0, firstColumn - reach);
  const toColumn = Math.min(columns - 1, lastColumn + reach);
  const drawSpread = (sprite: HTMLCanvasElement, column: number, row: number, cells: number) => {
    const size = cellPx * cells;
    const offset = (size - cellPx) * HALF;
    ctx.drawImage(sprite, transform.x + column * cellPx - offset, transform.y + row * cellPx - offset, size, size);
  };
  const { backingColors } = sprites;
  if (backingColors) {
    for (let row = fromRow; row <= toRow; row++) {
      for (let column = fromColumn; column <= toColumn; column++) {
        const cell = row * columns + column;
        if (!isPlaced(cell)) continue;
        ctx.fillStyle = backingColors[shownColor(puzzle, state, cell)];
        ctx.fillRect(transform.x + column * cellPx, transform.y + row * cellPx, cellPx, cellPx);
      }
    }
  }
  for (let row = fromRow; row <= toRow; row++) {
    for (let column = fromColumn; column <= toColumn; column++) {
      const cell = row * columns + column;
      if (!isPlaced(cell)) continue;
      const variant = cellVariant(column, row, variants);
      drawSpread(sprites.piece(shownColor(puzzle, state, cell), cellDevicePx, variant), column, row, spread);
    }
  }
  if (fringeSpread !== undefined) {
    const isPlacedAt = (column: number, row: number) =>
      column >= 0 && column < columns && row >= 0 && row < rows && isPlaced(row * columns + column);
    for (let row = fromRow; row <= toRow; row++) {
      for (let column = fromColumn; column <= toColumn; column++) {
        if (!isPlacedAt(column, row)) continue;
        const color = shownColor(puzzle, state, row * columns + column);
        const variant = cellVariant(column, row, variants);
        SIDE_STEPS.forEach(([stepColumn, stepRow], side) => {
          if (isPlacedAt(column + stepColumn, row + stepRow)) return;
          drawSpread(sprites.fringe(color, cellDevicePx, variant, side), column, row, fringeSpread);
        });
      }
    }
  }

  if (labels.length === 0) return;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${Math.round(cellPx * LABEL_FONT_OF_CELL)}px ${LABEL_FONT_FAMILY}`;
  for (const { cell, color } of labels) {
    ctx.fillStyle = color;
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
    BeadSprites.forPuzzle(puzzle),
    state,
    { scale: cellPx, x: 0, y: 0 },
    canvas.width,
    canvas.height,
    1,
    true,
  );
  return canvas;
}
