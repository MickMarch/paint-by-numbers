import { boardColorInfo } from '../engine/boards';
import type { GridMaterial } from '../engine/materials';

/** Canvas drawings of one grid piece per material, filling a size x size cell. Light comes from the top left. */

export type Rgb = readonly [number, number, number];
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
const HALF = 0.5;
const FULL_TURN = Math.PI * 2;

export function rgbString(rgb: Rgb): string {
  return `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`;
}

export function mix(from: Rgb, to: Rgb, amount: number): string {
  const channel = (i: number) => Math.round(from[i] + (to[i] - from[i]) * amount);
  return `rgb(${channel(0)} ${channel(1)} ${channel(2)})`;
}

function setDropShadow(ctx: CanvasRenderingContext2D, scale: number, shadow: DropShadow): void {
  ctx.shadowColor = `rgb(0 0 0 / ${shadow.alpha})`;
  ctx.shadowBlur = scale * shadow.blur;
  ctx.shadowOffsetX = scale * shadow.offsetX;
  ctx.shadowOffsetY = scale * shadow.offsetY;
}

function clearShadow(ctx: CanvasRenderingContext2D): void {
  ctx.shadowColor = 'transparent';
}

interface DropShadow {
  alpha: number;
  blur: number;
  offsetX: number;
  offsetY: number;
}

/** Glossy round bead; values are fractions of the sprite (radius) or bead radius. */
const PEARL = {
  /** Neighbors touch on the pegboard, matching fuse beads. */
  radiusOfSprite: 0.5,
  shadow: { alpha: 0.32, blur: 0.06, offsetX: 0.02, offsetY: 0.04 },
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
  setDropShadow(ctx, radius, PEARL.shadow);
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, FULL_TURN);
  ctx.fill();
  clearShadow(ctx);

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

/** Short plastic tube seen from above: a ring with a hole showing the board. */
const FUSE = {
  /** Neighbors touch on the pegboard, as real fuse beads do. */
  outerOfSprite: 0.5,
  holeOfOuter: 0.36,
  shadow: { alpha: 0.3, blur: 0.06, offsetX: 0.02, offsetY: 0.04 },
  lightMix: 0.35,
  shadeMix: 0.35,
  rimWidthOfOuter: 0.09,
  rimAlpha: 0.45,
  wallWidthOfOuter: 0.08,
  wallAlpha: 0.35,
  /** Arc lit by the top-left light, in radians. */
  litArcStart: Math.PI * 0.95,
  litArcEnd: Math.PI * 1.65,
} as const;

function drawFuse(ctx: CanvasRenderingContext2D, rgb: Rgb, size: number): void {
  const center = size * HALF;
  const outer = size * FUSE.outerOfSprite;
  const hole = outer * FUSE.holeOfOuter;
  const body = ctx.createLinearGradient(center - outer, center - outer, center + outer, center + outer);
  body.addColorStop(0, mix(rgb, WHITE, FUSE.lightMix));
  body.addColorStop(HALF, rgbString(rgb));
  body.addColorStop(1, mix(rgb, BLACK, FUSE.shadeMix));
  ctx.fillStyle = body;
  setDropShadow(ctx, outer, FUSE.shadow);
  ctx.beginPath();
  ctx.arc(center, center, outer, 0, FULL_TURN);
  ctx.arc(center, center, hole, 0, FULL_TURN, true);
  ctx.fill('evenodd');
  clearShadow(ctx);

  ctx.lineCap = 'round';
  ctx.lineWidth = outer * FUSE.rimWidthOfOuter;
  ctx.strokeStyle = `rgb(255 255 255 / ${FUSE.rimAlpha})`;
  ctx.beginPath();
  ctx.arc(center, center, outer - ctx.lineWidth, FUSE.litArcStart, FUSE.litArcEnd);
  ctx.stroke();

  // The inside wall facing the light is in shadow.
  ctx.lineWidth = outer * FUSE.wallWidthOfOuter;
  ctx.strokeStyle = `rgb(0 0 0 / ${FUSE.wallAlpha})`;
  ctx.beginPath();
  ctx.arc(center, center, hole + ctx.lineWidth * HALF, FUSE.litArcStart, FUSE.litArcEnd);
  ctx.stroke();
}

/** 1x1 brick from above: bevelled square tile with a round stud. */
const BRICK = {
  insetOfSprite: 0.02,
  cornerOfSprite: 0.06,
  bevelAlpha: 0.28,
  bevelStop: 0.35,
  studOfSprite: 0.3,
  studShadow: { alpha: 0.4, blur: 0.18, offsetX: 0.08, offsetY: 0.14 },
  studLightMix: 0.22,
  studShadeMix: 0.18,
  studRimWidthOfStud: 0.12,
  studRimAlpha: 0.55,
  litArcStart: Math.PI * 0.9,
  litArcEnd: Math.PI * 1.7,
} as const;

function drawBrick(ctx: CanvasRenderingContext2D, rgb: Rgb, size: number): void {
  const inset = size * BRICK.insetOfSprite;
  const tile = size - inset * 2;
  ctx.fillStyle = rgbString(rgb);
  ctx.beginPath();
  ctx.roundRect(inset, inset, tile, tile, size * BRICK.cornerOfSprite);
  ctx.fill();

  const bevel = ctx.createLinearGradient(inset, inset, inset + tile, inset + tile);
  bevel.addColorStop(0, `rgb(255 255 255 / ${BRICK.bevelAlpha})`);
  bevel.addColorStop(BRICK.bevelStop, 'rgb(255 255 255 / 0)');
  bevel.addColorStop(1 - BRICK.bevelStop, 'rgb(0 0 0 / 0)');
  bevel.addColorStop(1, `rgb(0 0 0 / ${BRICK.bevelAlpha})`);
  ctx.fillStyle = bevel;
  ctx.fill();

  const center = size * HALF;
  const stud = size * BRICK.studOfSprite;
  const studBody = ctx.createLinearGradient(center - stud, center - stud, center + stud, center + stud);
  studBody.addColorStop(0, mix(rgb, WHITE, BRICK.studLightMix));
  studBody.addColorStop(1, mix(rgb, BLACK, BRICK.studShadeMix));
  ctx.fillStyle = studBody;
  setDropShadow(ctx, stud, BRICK.studShadow);
  ctx.beginPath();
  ctx.arc(center, center, stud, 0, FULL_TURN);
  ctx.fill();
  clearShadow(ctx);

  ctx.lineCap = 'round';
  ctx.lineWidth = stud * BRICK.studRimWidthOfStud;
  ctx.strokeStyle = `rgb(255 255 255 / ${BRICK.studRimAlpha})`;
  ctx.beginPath();
  ctx.arc(center, center, stud - ctx.lineWidth * HALF, BRICK.litArcStart, BRICK.litArcEnd);
  ctx.stroke();
}

/** Small deterministic generator so each tuft variant keeps its strands at every sprite size. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

/** Sides of a cell, clockwise from the top. Fringes are drawn for the top and rotated. */
export const CELL_SIDES = 4;
const QUARTER_TURN = Math.PI / 2;

interface StrandSet {
  count: number;
  minLengthOfCell: number;
  lengthSpreadOfCell: number;
  minWidthOfCell: number;
  widthSpreadOfCell: number;
  alpha: number;
}

interface FringeStrandSet extends StrandSet {
  /** How far inside the cell's edge strands start. */
  startDepthOfCell: number;
  wanderRadians: number;
}

/**
 * Latch hook knot of cut yarn. The body is a dense patch of strands in every direction that
 * reaches a little into the neighbors, so packed knots blend into one pile. Each side facing
 * an empty square or the picture's edge also gets a fringe of loose strands spilling over it.
 * Lengths are fractions of the cell.
 */
const TUFT = {
  bodySpread: 1.3,
  fringeSpread: 2,
  variants: 4,
  variantSeedStep: 7919,
  sideSeedStep: 104729,
  bodyShadeMix: 0.06,
  body: {
    count: 170,
    /** Strands start anywhere in a square this far either side of the center. */
    startHalfOfCell: 0.55,
    minLengthOfCell: 0.12,
    lengthSpreadOfCell: 0.22,
    minWidthOfCell: 0.035,
    widthSpreadOfCell: 0.035,
    alpha: 0.85,
  },
  fringe: {
    count: 45,
    startDepthOfCell: 0.22,
    minLengthOfCell: 0.16,
    lengthSpreadOfCell: 0.28,
    minWidthOfCell: 0.03,
    widthSpreadOfCell: 0.03,
    wanderRadians: Math.PI * 0.3,
    alpha: 0.85,
  },
  fuzz: {
    count: 30,
    startDepthOfCell: 0.05,
    minLengthOfCell: 0.15,
    lengthSpreadOfCell: 0.3,
    minWidthOfCell: 0.012,
    widthSpreadOfCell: 0.012,
    wanderRadians: Math.PI * 0.35,
    alpha: 0.5,
  },
  /** Fringe strands start along this much of the side, centered, so corners fill in too. */
  fringeHalfWidthOfCell: 0.58,
  bendOfLength: 0.45,
  /** Random light or shade on each strand, as a mix amount. */
  toneSpread: 0.14,
  /** Gentle pile shading: lighter toward the top left, per cell of offset from the knot. */
  lightPerCell: 0.04,
} as const;

function toned(rgb: Rgb, tone: number): string {
  return tone >= 0 ? mix(rgb, WHITE, tone) : mix(rgb, BLACK, -tone);
}

/** Draws curved yarn strands; positions are in cells from the knot, rotated by the side. */
function strandPainter(ctx: CanvasRenderingContext2D, rgb: Rgb, size: number, cell: number, random: () => number) {
  const center = size * HALF;
  const signed = () => random() * 2 - 1;
  ctx.lineCap = 'round';
  return (set: StrandSet, rotation: number, start: () => [number, number], heading: () => number) => {
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    ctx.globalAlpha = set.alpha;
    for (let i = 0; i < set.count; i++) {
      const [localX, localY] = start();
      const angle = heading() + rotation;
      const length = set.minLengthOfCell + random() * set.lengthSpreadOfCell;
      const x0 = localX * cos - localY * sin;
      const y0 = localX * sin + localY * cos;
      const x1 = x0 + Math.cos(angle) * length;
      const y1 = y0 + Math.sin(angle) * length;
      const bend = signed() * length * TUFT.bendOfLength;
      const midX = (x0 + x1) * HALF - Math.sin(angle) * bend;
      const midY = (y0 + y1) * HALF + Math.cos(angle) * bend;
      const tone = signed() * TUFT.toneSpread - (x0 + x1 + y0 + y1) * HALF * TUFT.lightPerCell;
      ctx.strokeStyle = toned(rgb, tone);
      ctx.lineWidth = cell * (set.minWidthOfCell + random() * set.widthSpreadOfCell);
      ctx.beginPath();
      ctx.moveTo(center + x0 * cell, center + y0 * cell);
      ctx.quadraticCurveTo(center + midX * cell, center + midY * cell, center + x1 * cell, center + y1 * cell);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
}

function drawTuftBody(ctx: CanvasRenderingContext2D, rgb: Rgb, size: number, variant: number): void {
  const random = seededRandom((variant + 1) * TUFT.variantSeedStep);
  const cell = size / TUFT.bodySpread;

  const paint = strandPainter(ctx, rgb, size, cell, random);
  const half = TUFT.body.startHalfOfCell;
  paint(
    TUFT.body,
    0,
    () => [(random() * 2 - 1) * half, (random() * 2 - 1) * half],
    () => random() * FULL_TURN,
  );
}

/** Loose strands spilling over one side, 0 being the top and counting clockwise. */
function drawTuftFringe(ctx: CanvasRenderingContext2D, rgb: Rgb, size: number, variant: number, side: number): void {
  const random = seededRandom((variant + 1) * TUFT.variantSeedStep + (side + 1) * TUFT.sideSeedStep);
  const cell = size / TUFT.fringeSpread;
  const paint = strandPainter(ctx, rgb, size, cell, random);
  const outward = -QUARTER_TURN;
  const sets: readonly FringeStrandSet[] = [TUFT.fringe, TUFT.fuzz];
  for (const set of sets) {
    paint(
      set,
      side * QUARTER_TURN,
      () => [(random() * 2 - 1) * TUFT.fringeHalfWidthOfCell, -HALF + random() * set.startDepthOfCell],
      () => outward + (random() * 2 - 1) * set.wanderRadians,
    );
  }
}

type PieceDrawer = (ctx: CanvasRenderingContext2D, rgb: Rgb, size: number, variant: number) => void;
type FringeDrawer = (ctx: CanvasRenderingContext2D, rgb: Rgb, size: number, variant: number, side: number) => void;

const DRAWERS: Record<GridMaterial, PieceDrawer> = {
  pearl: drawPearl,
  fuse: drawFuse,
  brick: drawBrick,
  latch: drawTuftBody,
};

const FRINGE_DRAWERS: Partial<Record<GridMaterial, FringeDrawer>> = {
  latch: drawTuftFringe,
};

export interface PieceShape {
  /** Cells the piece's sprite covers; above 1 it reaches into its neighbors. */
  spread: number;
  /** Distinct looks a piece varies between, picked per cell. */
  variants: number;
  /** Cells a side fringe's sprite covers, for pieces that spill over empty neighbors. */
  fringeSpread?: number;
  /**
   * Shade mixed into a flat backing filled under every placed cell before any piece, so
   * gaps between strands show yarn color rather than the board.
   */
  backingShade?: number;
}

export const PIECE_SHAPES: Record<GridMaterial, PieceShape> = {
  pearl: { spread: 1, variants: 1 },
  fuse: { spread: 1, variants: 1 },
  brick: { spread: 1, variants: 1 },
  latch: {
    spread: TUFT.bodySpread,
    variants: TUFT.variants,
    fringeSpread: TUFT.fringeSpread,
    backingShade: TUFT.bodyShadeMix,
  },
};

/** Draws one piece filling a size x size sprite, which covers PIECE_SHAPES[material].spread cells. */
export function drawPiece(
  ctx: CanvasRenderingContext2D,
  material: GridMaterial,
  rgb: Rgb,
  size: number,
  variant = 0,
): void {
  DRAWERS[material](ctx, rgb, size, variant);
}

/** Draws the fringe a piece spills over an empty neighbor on the given side. */
export function drawFringe(
  ctx: CanvasRenderingContext2D,
  material: GridMaterial,
  rgb: Rgb,
  size: number,
  variant: number,
  side: number,
): void {
  FRINGE_DRAWERS[material]?.(ctx, rgb, size, variant, side);
}

/** How the board looks under and between pieces. */
export interface BoardStyle {
  color: string;
  /** What marks an empty spot: a peg, a baseplate stud or a hole in rug canvas. */
  emptySpot: 'peg' | 'stud' | 'hole';
  /** Baseplate color for stud boards. */
  studRgb?: Rgb;
}

export const BOARD_STYLES: Record<GridMaterial, BoardStyle> = {
  pearl: { color: '#fbfbfd', emptySpot: 'peg' },
  fuse: { color: '#f4f4f7', emptySpot: 'peg' },
  brick: { color: '#c3c7ce', emptySpot: 'stud', studRgb: [200, 204, 211] },
  latch: { color: '#e8dfc9', emptySpot: 'hole' },
};

/** Empty baseplate studs catch a little more light than the plate around them. */
const STUD_LIFT = 0.08;

const HEX_RADIX = 16;
const HEX_CHANNEL = /[0-9a-f]{2}/gi;

/** The board's color as numbers, for 3D. */
export function boardRgb(material: GridMaterial, boardColor: string | undefined): Rgb {
  const { rgb } = boardColorInfo(boardColor);
  if (rgb) return rgb;
  const [r, g, b] = (BOARD_STYLES[material].color.match(HEX_CHANNEL) ?? []).map((hex) => parseInt(hex, HEX_RADIX));
  return [r, g, b];
}

/** The material's board in the painting's chosen color. */
export function boardStyle(material: GridMaterial, boardColor: string | undefined): BoardStyle {
  const base = BOARD_STYLES[material];
  const { rgb } = boardColorInfo(boardColor);
  if (!rgb) return base;
  const lifted = rgb.map((channel) => Math.round(channel + (255 - channel) * STUD_LIFT)) as unknown as Rgb;
  return { ...base, color: rgbString(rgb), studRgb: base.studRgb && lifted };
}
