import type { GridMaterial } from "../engine/materials";

/** Canvas drawings of one grid piece per material, filling a size x size cell. Light comes from the top left. */

export type Rgb = readonly [number, number, number];
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
const HALF = 0.5;
const FULL_TURN = Math.PI * 2;

export function rgbString(rgb: Rgb): string {
  return `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`;
}

function mixRgb(from: Rgb, to: Rgb, amount: number): Rgb {
  const channel = (i: number) =>
    Math.round(from[i] + (to[i] - from[i]) * amount);
  return [channel(0), channel(1), channel(2)];
}

export function mix(from: Rgb, to: Rgb, amount: number): string {
  return rgbString(mixRgb(from, to, amount));
}

function transparentRgb(rgb: Rgb): string {
  return `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]} / 0)`;
}

function setDropShadow(
  ctx: CanvasRenderingContext2D,
  scale: number,
  shadow: DropShadow,
): void {
  ctx.shadowColor = `rgb(0 0 0 / ${shadow.alpha})`;
  ctx.shadowBlur = scale * shadow.blur;
  ctx.shadowOffsetX = scale * shadow.offsetX;
  ctx.shadowOffsetY = scale * shadow.offsetY;
}

function clearShadow(ctx: CanvasRenderingContext2D): void {
  ctx.shadowColor = "transparent";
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

function drawPearl(
  ctx: CanvasRenderingContext2D,
  rgb: Rgb,
  size: number,
): void {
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
  const gloss = ctx.createRadialGradient(
    glossX,
    glossY,
    0,
    glossX,
    glossY,
    radius * PEARL.glossRadiusX,
  );
  gloss.addColorStop(0, `rgb(255 255 255 / ${PEARL.glossAlpha})`);
  gloss.addColorStop(1, "rgb(255 255 255 / 0)");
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
  const body = ctx.createLinearGradient(
    center - outer,
    center - outer,
    center + outer,
    center + outer,
  );
  body.addColorStop(0, mix(rgb, WHITE, FUSE.lightMix));
  body.addColorStop(HALF, rgbString(rgb));
  body.addColorStop(1, mix(rgb, BLACK, FUSE.shadeMix));
  ctx.fillStyle = body;
  setDropShadow(ctx, outer, FUSE.shadow);
  ctx.beginPath();
  ctx.arc(center, center, outer, 0, FULL_TURN);
  ctx.arc(center, center, hole, 0, FULL_TURN, true);
  ctx.fill("evenodd");
  clearShadow(ctx);

  ctx.lineCap = "round";
  ctx.lineWidth = outer * FUSE.rimWidthOfOuter;
  ctx.strokeStyle = `rgb(255 255 255 / ${FUSE.rimAlpha})`;
  ctx.beginPath();
  ctx.arc(
    center,
    center,
    outer - ctx.lineWidth,
    FUSE.litArcStart,
    FUSE.litArcEnd,
  );
  ctx.stroke();

  // The inside wall facing the light is in shadow.
  ctx.lineWidth = outer * FUSE.wallWidthOfOuter;
  ctx.strokeStyle = `rgb(0 0 0 / ${FUSE.wallAlpha})`;
  ctx.beginPath();
  ctx.arc(
    center,
    center,
    hole + ctx.lineWidth * HALF,
    FUSE.litArcStart,
    FUSE.litArcEnd,
  );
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

function drawBrick(
  ctx: CanvasRenderingContext2D,
  rgb: Rgb,
  size: number,
): void {
  const inset = size * BRICK.insetOfSprite;
  const tile = size - inset * 2;
  ctx.fillStyle = rgbString(rgb);
  ctx.beginPath();
  ctx.roundRect(inset, inset, tile, tile, size * BRICK.cornerOfSprite);
  ctx.fill();

  const bevel = ctx.createLinearGradient(
    inset,
    inset,
    inset + tile,
    inset + tile,
  );
  bevel.addColorStop(0, `rgb(255 255 255 / ${BRICK.bevelAlpha})`);
  bevel.addColorStop(BRICK.bevelStop, "rgb(255 255 255 / 0)");
  bevel.addColorStop(1 - BRICK.bevelStop, "rgb(0 0 0 / 0)");
  bevel.addColorStop(1, `rgb(0 0 0 / ${BRICK.bevelAlpha})`);
  ctx.fillStyle = bevel;
  ctx.fill();

  const center = size * HALF;
  const stud = size * BRICK.studOfSprite;
  const studBody = ctx.createLinearGradient(
    center - stud,
    center - stud,
    center + stud,
    center + stud,
  );
  studBody.addColorStop(0, mix(rgb, WHITE, BRICK.studLightMix));
  studBody.addColorStop(1, mix(rgb, BLACK, BRICK.studShadeMix));
  ctx.fillStyle = studBody;
  setDropShadow(ctx, stud, BRICK.studShadow);
  ctx.beginPath();
  ctx.arc(center, center, stud, 0, FULL_TURN);
  ctx.fill();
  clearShadow(ctx);

  ctx.lineCap = "round";
  ctx.lineWidth = stud * BRICK.studRimWidthOfStud;
  ctx.strokeStyle = `rgb(255 255 255 / ${BRICK.studRimAlpha})`;
  ctx.beginPath();
  ctx.arc(
    center,
    center,
    stud - ctx.lineWidth * HALF,
    BRICK.litArcStart,
    BRICK.litArcEnd,
  );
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

/**
 * Latch hook tuft: cut yarn knotted into one canvas square, its pile spilling past the square
 * so neighbors blend and empty squares or the picture's edge are covered. Lengths are
 * fractions of the cell; the sprite is TUFT.spread cells wide.
 */
const TUFT = {
  spread: 1.8,
  variants: 4,
  variantSeedStep: 7919,
  coreOpaqueOfCell: 0.5,
  coreFadeOfCell: 0.74,
  coreShadeMix: 0.04,
  /** Pile strands: start anywhere in the knot's mound, lean outward with some wander. */
  strands: {
    count: 170,
    startMaxOfCell: 0.48,
    minLengthOfCell: 0.14,
    lengthSpreadOfCell: 0.22,
    minWidthOfCell: 0.035,
    widthSpreadOfCell: 0.03,
    wanderRadians: Math.PI * 0.4,
    alpha: 0.85,
  },
  /** Loose fibers at the rim that reach into neighboring squares. */
  fuzz: {
    count: 70,
    startMaxOfCell: 0.55,
    minLengthOfCell: 0.12,
    lengthSpreadOfCell: 0.26,
    minWidthOfCell: 0.014,
    widthSpreadOfCell: 0.012,
    wanderRadians: Math.PI * 0.25,
    alpha: 0.5,
  },
  bendOfLength: 0.45,
  /** Random light or shade on each strand, as a mix amount. */
  toneSpread: 0.12,
  /** Mound shading: lighter toward the top left, darker toward the bottom right, per cell of offset. */
  moundLightPerCell: 0.22,
  shadow: { alpha: 0.2, blur: 0.14, offsetX: 0.03, offsetY: 0.06 },
} as const;

interface StrandSet {
  count: number;
  startMaxOfCell: number;
  minLengthOfCell: number;
  lengthSpreadOfCell: number;
  minWidthOfCell: number;
  widthSpreadOfCell: number;
  wanderRadians: number;
  alpha: number;
}

function toned(rgb: Rgb, tone: number): string {
  return tone >= 0 ? mix(rgb, WHITE, tone) : mix(rgb, BLACK, -tone);
}

function drawTuft(
  ctx: CanvasRenderingContext2D,
  rgb: Rgb,
  size: number,
  variant: number,
): void {
  const random = seededRandom((variant + 1) * TUFT.variantSeedStep);
  const signed = () => random() * 2 - 1;
  const center = size * HALF;
  const cell = size / TUFT.spread;

  const coreRgb = mixRgb(rgb, BLACK, TUFT.coreShadeMix);
  const core = ctx.createRadialGradient(
    center,
    center,
    0,
    center,
    center,
    cell * TUFT.coreFadeOfCell,
  );
  core.addColorStop(0, rgbString(coreRgb));
  core.addColorStop(
    TUFT.coreOpaqueOfCell / TUFT.coreFadeOfCell,
    rgbString(coreRgb),
  );
  core.addColorStop(1, transparentRgb(coreRgb));
  ctx.fillStyle = core;
  setDropShadow(ctx, cell, TUFT.shadow);
  ctx.beginPath();
  ctx.arc(center, center, cell * TUFT.coreFadeOfCell, 0, FULL_TURN);
  ctx.fill();
  clearShadow(ctx);

  ctx.lineCap = "round";
  const drawStrands = (set: StrandSet) => {
    ctx.globalAlpha = set.alpha;
    for (let i = 0; i < set.count; i++) {
      // Square root keeps starts evenly spread over the mound instead of bunched at the knot.
      const place = random() * FULL_TURN;
      const reach = Math.sqrt(random()) * cell * set.startMaxOfCell;
      const x0 = center + Math.cos(place) * reach;
      const y0 = center + Math.sin(place) * reach;
      const heading = place + signed() * set.wanderRadians;
      const length =
        cell * (set.minLengthOfCell + random() * set.lengthSpreadOfCell);
      const cos = Math.cos(heading);
      const sin = Math.sin(heading);
      const x1 = x0 + cos * length;
      const y1 = y0 + sin * length;
      const bend = signed() * length * TUFT.bendOfLength;
      const midX = (x0 + x1) * HALF - sin * bend;
      const midY = (y0 + y1) * HALF + cos * bend;
      const offsetCells =
        ((x0 + x1) * HALF - center + ((y0 + y1) * HALF - center)) / cell;
      const tone =
        signed() * TUFT.toneSpread - offsetCells * TUFT.moundLightPerCell;
      ctx.strokeStyle = toned(rgb, tone);
      ctx.lineWidth =
        cell * (set.minWidthOfCell + random() * set.widthSpreadOfCell);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(midX, midY, x1, y1);
      ctx.stroke();
    }
  };
  drawStrands(TUFT.fuzz);
  drawStrands(TUFT.strands);
  ctx.globalAlpha = 1;
}

type PieceDrawer = (
  ctx: CanvasRenderingContext2D,
  rgb: Rgb,
  size: number,
  variant: number,
) => void;

const DRAWERS: Record<GridMaterial, PieceDrawer> = {
  pearl: drawPearl,
  fuse: drawFuse,
  brick: drawBrick,
  latch: drawTuft,
};

/** How far each material's piece reaches, in cells, and how many shapes it varies between. */
export const PIECE_SHAPES: Record<
  GridMaterial,
  { spread: number; variants: number }
> = {
  pearl: { spread: 1, variants: 1 },
  fuse: { spread: 1, variants: 1 },
  brick: { spread: 1, variants: 1 },
  latch: { spread: TUFT.spread, variants: TUFT.variants },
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

/** How the board looks under and between pieces. */
export interface BoardStyle {
  color: string;
  /** What marks an empty spot: a peg, a baseplate stud or a hole in rug canvas. */
  emptySpot: "peg" | "stud" | "hole";
  /** Baseplate color for stud boards. */
  studRgb?: Rgb;
}

export const BOARD_STYLES: Record<GridMaterial, BoardStyle> = {
  pearl: { color: "#fbfbfd", emptySpot: "peg" },
  fuse: { color: "#f4f4f7", emptySpot: "peg" },
  brick: { color: "#c3c7ce", emptySpot: "stud", studRgb: [200, 204, 211] },
  latch: { color: "#e8dfc9", emptySpot: "hole" },
};
