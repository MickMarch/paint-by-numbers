import type { PaintPuzzle } from '../engine/pipeline';
import { appendChain, appendRegion, type PathSink } from './vectorScene';

/** Two decimals in image pixels is far finer than any printer resolves. */
const COORDINATE_PRECISION = 100;
const LABEL_FONT_TO_RADIUS = 1.1;
/** Label sizes as fractions of the picture's long side, so print size stays readable. */
const MIN_LABEL_OF_LONG_SIDE = 0.008;
const MAX_LABEL_OF_LONG_SIDE = 0.03;
const PERCENT = 100;

function round(value: number): number {
  return Math.round(value * COORDINATE_PRECISION) / COORDINATE_PRECISION;
}

/** Collects path commands as SVG path data. */
class SvgPathBuilder implements PathSink {
  private readonly parts: string[] = [];

  moveTo(x: number, y: number): void {
    this.parts.push(`M${round(x)} ${round(y)}`);
  }

  lineTo(x: number, y: number): void {
    this.parts.push(`L${round(x)} ${round(y)}`);
  }

  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void {
    this.parts.push(`Q${round(cx)} ${round(cy)} ${round(x)} ${round(y)}`);
  }

  closePath(): void {
    this.parts.push('Z');
  }

  toString(): string {
    return this.parts.join('');
  }
}

export interface PrintLabel {
  x: number;
  y: number;
  size: number;
  text: string;
}

export interface PrintColor {
  color: number;
  /** Share of the picture's area this color covers, 0..100. */
  percent: number;
  /** Fill path of every region in this color. */
  path: string;
}

export interface PaintKit {
  width: number;
  height: number;
  /** Every border, including the picture's edge. */
  outlinePath: string;
  labels: PrintLabel[];
  colors: PrintColor[];
}

/** Vector outline, numbers and per-color fills for printing a paint by numbers kit. */
export function buildPaintKit(puzzle: PaintPuzzle): PaintKit {
  const { vector, width, height } = puzzle;
  const outline = new SvgPathBuilder();
  for (let chain = 0; chain < vector.chainCount; chain++) appendChain(outline, vector, chain, false, true);

  const longSide = Math.max(width, height);
  const minLabel = longSide * MIN_LABEL_OF_LONG_SIDE;
  const maxLabel = longSide * MAX_LABEL_OF_LONG_SIDE;
  const labels: PrintLabel[] = [];
  const fills = Array.from({ length: puzzle.colorCount }, () => new SvgPathBuilder());
  for (let region = 0; region < puzzle.regionCount; region++) {
    const color = puzzle.regionColor[region];
    appendRegion(fills[color], vector, region);
    labels.push({
      x: round(puzzle.anchorX[region]),
      y: round(puzzle.anchorY[region]),
      size: round(Math.min(maxLabel, Math.max(minLabel, puzzle.anchorRadius[region] * LABEL_FONT_TO_RADIUS))),
      text: String(color + 1),
    });
  }

  const totalArea = puzzle.colorArea.reduce((sum, area) => sum + area, 0) || 1;
  const colors = fills.map((fill, color) => ({
    color,
    percent: (puzzle.colorArea[color] / totalArea) * PERCENT,
    path: fill.toString(),
  }));
  return { width, height, outlinePath: outline.toString(), labels, colors };
}
