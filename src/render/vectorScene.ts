import type { PaintPuzzle } from '../engine/pipeline';
import { RING_END, type VectorData } from '../engine/vectorize';
import { regionDisplayRgb, type DisplayState } from './raster';

const POINT_STRIDE = 2;
const REVERSED_BIT = 1;
const OUTSIDE = -1;
const HALF = 0.5;

/** Anything that accepts path commands: a canvas Path2D or an SVG path builder. */
export interface PathSink {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void;
  closePath(): void;
}

/**
 * Appends a chain as midpoint quadratic curves. The construction is symmetric, so a
 * chain traced forward or backward yields the identical curve on both sides.
 */
export function appendChain(
  path: PathSink,
  data: VectorData,
  chain: number,
  reversed: boolean,
  startNew: boolean,
): void {
  const start = data.chainOffsets[chain];
  const count = data.chainOffsets[chain + 1] - start;
  const pts = data.chainPoints;
  const px = (i: number) => pts[(start + (reversed ? count - 1 - i : i)) * POINT_STRIDE];
  const py = (i: number) => pts[(start + (reversed ? count - 1 - i : i)) * POINT_STRIDE + 1];

  if (data.chainClosed[chain]) {
    const last = count - 1;
    path.moveTo((px(last) + px(0)) * HALF, (py(last) + py(0)) * HALF);
    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count;
      path.quadraticCurveTo(px(i), py(i), (px(i) + px(next)) * HALF, (py(i) + py(next)) * HALF);
    }
    path.closePath();
    return;
  }

  if (startNew) path.moveTo(px(0), py(0));
  else path.lineTo(px(0), py(0));
  if (count < 3) {
    path.lineTo(px(count - 1), py(count - 1));
    return;
  }
  path.lineTo((px(0) + px(1)) * HALF, (py(0) + py(1)) * HALF);
  for (let i = 1; i < count - 1; i++) {
    path.quadraticCurveTo(px(i), py(i), (px(i) + px(i + 1)) * HALF, (py(i) + py(i + 1)) * HALF);
  }
  path.lineTo(px(count - 1), py(count - 1));
}

/** Appends every ring that bounds a region, holes included. */
export function appendRegion(path: PathSink, data: VectorData, region: number): void {
  let ringStart = true;
  for (let i = data.regionRingOffsets[region]; i < data.regionRingOffsets[region + 1]; i++) {
    const entry = data.ringEntries[i];
    if (entry === RING_END) {
      path.closePath();
      ringStart = true;
      continue;
    }
    appendChain(path, data, entry >> 1, (entry & REVERSED_BIT) === REVERSED_BIT, ringStart);
    ringStart = false;
  }
}

function rgbKey(rgb: number[]): string {
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

/** Resolution-independent geometry for one puzzle. Coordinates are image pixels. */
export class VectorScene {
  private readonly regionPaths: Path2D[];
  private lead: Path2D | null = null;

  constructor(private readonly puzzle: PaintPuzzle) {
    const data = puzzle.vector;
    this.regionPaths = new Array(puzzle.regionCount);
    for (let region = 0; region < puzzle.regionCount; region++) {
      const path = new Path2D();
      appendRegion(path, data, region);
      this.regionPaths[region] = path;
    }
  }

  regionPath(region: number): Path2D {
    return this.regionPaths[region];
  }

  /** One combined path per displayed color, so a frame needs only a few fill calls. */
  buildFillGroups(state: DisplayState): Map<string, Path2D> {
    const groups = new Map<string, Path2D>();
    const rgb = [0, 0, 0];
    for (let region = 0; region < this.puzzle.regionCount; region++) {
      regionDisplayRgb(this.puzzle, state, region, rgb);
      const key = rgbKey(rgb);
      let group = groups.get(key);
      if (!group) {
        group = new Path2D();
        groups.set(key, group);
      }
      group.addPath(this.regionPaths[region]);
    }
    return groups;
  }

  /** Every border between two regions, for stained glass leads. Built once on first use. */
  leadPath(): Path2D {
    if (this.lead) return this.lead;
    const data = this.puzzle.vector;
    const path = new Path2D();
    for (let chain = 0; chain < data.chainCount; chain++) {
      if (data.chainLeft[chain] === OUTSIDE || data.chainRight[chain] === OUTSIDE) continue;
      appendChain(path, data, chain, false, true);
    }
    this.lead = path;
    return path;
  }

  /** Borders between two regions where at least one side is still unfilled. */
  buildBorderPath(state: DisplayState): Path2D | null {
    if (state.mode !== 'puzzle' || this.puzzle.kind === 'glass') return null;
    const data = this.puzzle.vector;
    const path = new Path2D();
    for (let chain = 0; chain < data.chainCount; chain++) {
      const left = data.chainLeft[chain];
      const right = data.chainRight[chain];
      if (left === OUTSIDE || right === OUTSIDE) continue;
      if (state.filled[left] && state.filled[right]) continue;
      appendChain(path, data, chain, false, true);
    }
    return path;
  }
}
