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
  radiusOfSprite: 0.41,
  shadow: { alpha: 0.4, blur: 0.16, offsetX: 0.06, offsetY: 0.12 },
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
  outerOfSprite: 0.44,
  holeOfOuter: 0.36,
  shadow: { alpha: 0.35, blur: 0.12, offsetX: 0.05, offsetY: 0.1 },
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

/** Crochet stitch: two yarn loops leaning apart in a V, with twisted plies. */
const STITCH = {
  loopCenterX: 0.3,
  loopCenterY: 0.5,
  loopRadiusX: 0.2,
  loopRadiusY: 0.5,
  loopLean: 0.32,
  shadow: { alpha: 0.3, blur: 0.08, offsetX: 0.03, offsetY: 0.05 },
  lightMix: 0.25,
  shadeMix: 0.35,
  plyCount: 5,
  plyWidthOfSprite: 0.035,
  plyAlpha: 0.22,
  plySlope: 1.4,
} as const;

function drawStitch(ctx: CanvasRenderingContext2D, rgb: Rgb, size: number): void {
  for (const side of [-1, 1]) {
    const centerX = size * (HALF + side * (HALF - STITCH.loopCenterX));
    const centerY = size * STITCH.loopCenterY;
    const radiusX = size * STITCH.loopRadiusX;
    const radiusY = size * STITCH.loopRadiusY;
    const lean = side * STITCH.loopLean;

    const body = ctx.createRadialGradient(
      centerX - radiusX * HALF,
      centerY - radiusY * HALF,
      0,
      centerX,
      centerY,
      radiusY,
    );
    body.addColorStop(0, mix(rgb, WHITE, STITCH.lightMix));
    body.addColorStop(1, mix(rgb, BLACK, STITCH.shadeMix));

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(centerX, centerY, radiusX, radiusY, lean, 0, FULL_TURN);
    ctx.fillStyle = body;
    setDropShadow(ctx, size, STITCH.shadow);
    ctx.fill();
    clearShadow(ctx);
    ctx.clip();

    // Diagonal plies give the yarn its twisted look.
    ctx.lineWidth = size * STITCH.plyWidthOfSprite;
    ctx.strokeStyle = `rgb(0 0 0 / ${STITCH.plyAlpha})`;
    const step = (radiusY * 2) / STITCH.plyCount;
    for (let ply = 0; ply <= STITCH.plyCount; ply++) {
      const y = centerY - radiusY + ply * step;
      ctx.beginPath();
      ctx.moveTo(centerX - radiusX * 2, y - side * radiusX * STITCH.plySlope);
      ctx.lineTo(centerX + radiusX * 2, y + side * radiusX * STITCH.plySlope);
      ctx.stroke();
    }
    ctx.restore();
  }
}

const DRAWERS: Record<GridMaterial, (ctx: CanvasRenderingContext2D, rgb: Rgb, size: number) => void> = {
  pearl: drawPearl,
  fuse: drawFuse,
  brick: drawBrick,
  crochet: drawStitch,
};

export function drawPiece(ctx: CanvasRenderingContext2D, material: GridMaterial, rgb: Rgb, size: number): void {
  DRAWERS[material](ctx, rgb, size);
}

/** How the board looks under and between pieces. */
export interface BoardStyle {
  color: string;
  /** What marks an empty spot: a peg, a baseplate stud, or nothing. */
  emptySpot: 'peg' | 'stud' | 'none';
  /** Baseplate color for stud boards. */
  studRgb?: Rgb;
}

export const BOARD_STYLES: Record<GridMaterial, BoardStyle> = {
  pearl: { color: '#fbfbfd', emptySpot: 'peg' },
  fuse: { color: '#f4f4f7', emptySpot: 'peg' },
  brick: { color: '#c3c7ce', emptySpot: 'stud', studRgb: [200, 204, 211] },
  crochet: { color: '#f3eee4', emptySpot: 'none' },
};
