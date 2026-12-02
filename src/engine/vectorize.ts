/**
 * Converts the region label map into shared vector borders.
 *
 * Borders run along pixel cracks. Each maximal run between junctions (corners where
 * three or more labels meet) becomes one chain, which is smoothed once and shared by
 * the regions on both sides, so adjacent fills never leave gaps.
 */

const EAST = 0;
const SOUTH = 1;
const WEST = 2;
const NORTH = 3;
const DIRECTION_COUNT = 4;
const OPPOSITE = 2;
const TURN_LEFT = 3;
const TURN_STRAIGHT = 0;
const TURN_RIGHT = 1;
const TURN_ORDER = [TURN_LEFT, TURN_STRAIGHT, TURN_RIGHT] as const;
const DIR_X = [1, 0, -1, 0] as const;
const DIR_Y = [0, 1, 0, -1] as const;

const OUTSIDE = -1;
const NO_EDGE = -1;
const NO_CHAIN = -1;
const POINT_STRIDE = 2;
const REVERSED_BIT = 1;

/** Separates rings inside VectorData.ringEntries. */
export const RING_END = -1;

export interface VectorOptions {
  /** Binomial smoothing passes per chain; more gives rounder curves. */
  smoothingPasses: number;
  /** Largest deviation in pixels a dropped point may have from the simplified chain. */
  simplifyTolerance: number;
}

export const DEFAULT_VECTOR_OPTIONS: VectorOptions = { smoothingPasses: 3, simplifyTolerance: 0.2 };

export interface VectorData {
  /** Smoothed chain points as x,y pairs in image pixels. */
  chainPoints: Float32Array;
  /** Point index (not float index) where each chain starts; length chainCount + 1. */
  chainOffsets: Int32Array;
  /** Region on the left of each chain in forward order, or -1 for outside the image. */
  chainLeft: Int32Array;
  /** Region on the right of each chain in forward order, or -1 for outside the image. */
  chainRight: Int32Array;
  /** 1 when the chain is a closed loop with no junctions. */
  chainClosed: Uint8Array;
  chainCount: number;
  /** Ring entries: chain * 2 + reversed, with RING_END after each ring. */
  ringEntries: Int32Array;
  /** Entry index where each region's rings start; length regionCount + 1. */
  regionRingOffsets: Int32Array;
}

export function vectorize(
  labels: Int32Array,
  width: number,
  height: number,
  regionCount: number,
  options: VectorOptions = DEFAULT_VECTOR_OPTIONS,
): VectorData {
  const vertexWidth = width + 1;
  const horizontalEdgeCount = width * (height + 1);
  const edgeCount = horizontalEdgeCount + vertexWidth * height;

  const labelAt = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= width || y >= height ? OUTSIDE : labels[y * width + x];

  const edgeFrom = (vx: number, vy: number, dir: number): number => {
    switch (dir) {
      case EAST:
        return vx < width ? vy * width + vx : NO_EDGE;
      case WEST:
        return vx > 0 ? vy * width + vx - 1 : NO_EDGE;
      case SOUTH:
        return vy < height ? horizontalEdgeCount + vy * vertexWidth + vx : NO_EDGE;
      case NORTH:
      default:
        return vy > 0 ? horizontalEdgeCount + (vy - 1) * vertexWidth + vx : NO_EDGE;
    }
  };

  // Pixels on each side of the crack leaving vertex (vx, vy) in direction dir (y points down).
  const leftOf = (vx: number, vy: number, dir: number): number =>
    dir === EAST
      ? labelAt(vx, vy - 1)
      : dir === SOUTH
        ? labelAt(vx, vy)
        : dir === WEST
          ? labelAt(vx - 1, vy)
          : labelAt(vx - 1, vy - 1);
  const rightOf = (vx: number, vy: number, dir: number): number =>
    dir === EAST
      ? labelAt(vx, vy)
      : dir === SOUTH
        ? labelAt(vx - 1, vy)
        : dir === WEST
          ? labelAt(vx - 1, vy - 1)
          : labelAt(vx, vy - 1);

  const isBoundary = (vx: number, vy: number, dir: number): boolean =>
    edgeFrom(vx, vy, dir) !== NO_EDGE && leftOf(vx, vy, dir) !== rightOf(vx, vy, dir);

  const junction = new Uint8Array(vertexWidth * (height + 1));
  for (let vy = 0; vy <= height; vy++) {
    for (let vx = 0; vx <= width; vx++) {
      let degree = 0;
      for (let dir = 0; dir < DIRECTION_COUNT; dir++) if (isBoundary(vx, vy, dir)) degree++;
      const isImageCorner = (vx === 0 || vx === width) && (vy === 0 || vy === height);
      if (degree > 0 && (degree !== 2 || isImageCorner)) junction[vy * vertexWidth + vx] = 1;
    }
  }

  const edgeChain = new Int32Array(edgeCount).fill(NO_CHAIN);
  const rawPoints: number[] = [];
  const rawOffsets: number[] = [];
  const chainLeft: number[] = [];
  const chainRight: number[] = [];
  const chainClosed: number[] = [];
  const startVertex: number[] = [];
  const startDir: number[] = [];
  const endVertex: number[] = [];
  const endDir: number[] = [];

  const traceChain = (vx: number, vy: number, dir: number): void => {
    const id = chainLeft.length;
    rawOffsets.push(rawPoints.length / POINT_STRIDE);
    chainLeft.push(leftOf(vx, vy, dir));
    chainRight.push(rightOf(vx, vy, dir));
    startVertex.push(vy * vertexWidth + vx);
    startDir.push(dir);
    const closed = !junction[vy * vertexWidth + vx];
    rawPoints.push(vx, vy);

    let x = vx;
    let y = vy;
    let heading = dir;
    for (;;) {
      edgeChain[edgeFrom(x, y, heading)] = id;
      x += DIR_X[heading];
      y += DIR_Y[heading];
      if (closed && x === vx && y === vy) break;
      rawPoints.push(x, y);
      if (junction[y * vertexWidth + x]) break;
      const back = (heading + OPPOSITE) % DIRECTION_COUNT;
      for (let next = 0; next < DIRECTION_COUNT; next++) {
        if (next !== back && isBoundary(x, y, next)) {
          heading = next;
          break;
        }
      }
    }
    endVertex.push(y * vertexWidth + x);
    endDir.push(heading);
    chainClosed.push(closed ? 1 : 0);
  };

  for (let vy = 0; vy <= height; vy++) {
    for (let vx = 0; vx <= width; vx++) {
      if (!junction[vy * vertexWidth + vx]) continue;
      for (let dir = 0; dir < DIRECTION_COUNT; dir++) {
        if (isBoundary(vx, vy, dir) && edgeChain[edgeFrom(vx, vy, dir)] === NO_CHAIN) traceChain(vx, vy, dir);
      }
    }
  }

  // Remaining boundary edges belong to junction-free loops.
  for (let edge = 0; edge < edgeCount; edge++) {
    if (edgeChain[edge] !== NO_CHAIN) continue;
    let vx: number;
    let vy: number;
    let dir: number;
    if (edge < horizontalEdgeCount) {
      vx = edge % width;
      vy = Math.floor(edge / width);
      dir = EAST;
    } else {
      const local = edge - horizontalEdgeCount;
      vx = local % vertexWidth;
      vy = Math.floor(local / vertexWidth);
      dir = SOUTH;
    }
    if (isBoundary(vx, vy, dir)) traceChain(vx, vy, dir);
  }

  const chainCount = chainLeft.length;
  rawOffsets.push(rawPoints.length / POINT_STRIDE);
  const { points, offsets } = smoothChains(rawPoints, rawOffsets, chainClosed, chainCount, options);

  // Rings: walk each region's boundary keeping the region on the left.
  const regionEntries: number[][] = Array.from({ length: regionCount }, () => []);
  for (let c = 0; c < chainCount; c++) {
    if (chainLeft[c] !== OUTSIDE) regionEntries[chainLeft[c]].push(c * 2);
    if (chainRight[c] !== OUTSIDE) regionEntries[chainRight[c]].push(c * 2 + REVERSED_BIT);
  }
  const used = new Uint8Array(chainCount * 2);
  const ringEntries: number[] = [];
  const regionRingOffsets = new Int32Array(regionCount + 1);

  for (let region = 0; region < regionCount; region++) {
    regionRingOffsets[region] = ringEntries.length;
    for (const first of regionEntries[region]) {
      if (used[first]) continue;
      let entry = first;
      for (let guard = 0; guard <= chainCount * 2; guard++) {
        ringEntries.push(entry);
        used[entry] = 1;
        const chain = entry >> 1;
        if (chainClosed[chain]) break;
        const reversed = (entry & REVERSED_BIT) === REVERSED_BIT;
        const vertex = reversed ? startVertex[chain] : endVertex[chain];
        const arriving = reversed ? (startDir[chain] + OPPOSITE) % DIRECTION_COUNT : endDir[chain];
        const vx = vertex % vertexWidth;
        const vy = Math.floor(vertex / vertexWidth);
        let next = -1;
        for (const turn of TURN_ORDER) {
          const dir = (arriving + turn) % DIRECTION_COUNT;
          if (edgeFrom(vx, vy, dir) === NO_EDGE) continue;
          if (leftOf(vx, vy, dir) === region && rightOf(vx, vy, dir) !== region) {
            const nextChain = edgeChain[edgeFrom(vx, vy, dir)];
            const forward = startVertex[nextChain] === vertex && startDir[nextChain] === dir;
            next = nextChain * 2 + (forward ? 0 : REVERSED_BIT);
            break;
          }
        }
        if (next < 0 || next === first) break;
        entry = next;
      }
      ringEntries.push(RING_END);
    }
  }
  regionRingOffsets[regionCount] = ringEntries.length;

  return {
    chainPoints: points,
    chainOffsets: offsets,
    chainLeft: Int32Array.from(chainLeft),
    chainRight: Int32Array.from(chainRight),
    chainClosed: Uint8Array.from(chainClosed),
    chainCount,
    ringEntries: Int32Array.from(ringEntries),
    regionRingOffsets,
  };
}

function smoothChains(
  rawPoints: number[],
  rawOffsets: number[],
  closedFlags: number[],
  chainCount: number,
  options: VectorOptions,
): { points: Float32Array; offsets: Int32Array } {
  const out: number[] = [];
  const offsets = new Int32Array(chainCount + 1);
  for (let c = 0; c < chainCount; c++) {
    offsets[c] = out.length / POINT_STRIDE;
    const start = rawOffsets[c];
    const count = rawOffsets[c + 1] - start;
    const xs = new Float64Array(count);
    const ys = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      xs[i] = rawPoints[(start + i) * POINT_STRIDE];
      ys[i] = rawPoints[(start + i) * POINT_STRIDE + 1];
    }
    const closed = closedFlags[c] === 1;
    smoothPolyline(xs, ys, closed, options.smoothingPasses);
    const keep = simplifyPolyline(xs, ys, closed, options.simplifyTolerance);
    for (let i = 0; i < count; i++) if (keep[i]) out.push(xs[i], ys[i]);
  }
  offsets[chainCount] = out.length / POINT_STRIDE;
  return { points: Float32Array.from(out), offsets };
}

/** Binomial [1 2 1] smoothing; open chains keep their junction endpoints fixed. */
function smoothPolyline(xs: Float64Array, ys: Float64Array, closed: boolean, passes: number): void {
  const n = xs.length;
  const minPoints = 3;
  if (n < minPoints) return;
  const tx = new Float64Array(n);
  const ty = new Float64Array(n);
  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < n; i++) {
      if (!closed && (i === 0 || i === n - 1)) {
        tx[i] = xs[i];
        ty[i] = ys[i];
        continue;
      }
      const prev = (i - 1 + n) % n;
      const next = (i + 1) % n;
      tx[i] = (xs[prev] + 2 * xs[i] + xs[next]) / 4;
      ty[i] = (ys[prev] + 2 * ys[i] + ys[next]) / 4;
    }
    xs.set(tx);
    ys.set(ty);
  }
}

/** Douglas-Peucker. Returns a keep flag per point. */
function simplifyPolyline(xs: Float64Array, ys: Float64Array, closed: boolean, tolerance: number): Uint8Array {
  const n = xs.length;
  const keep = new Uint8Array(n);
  if (n === 0) return keep;
  keep[0] = 1;
  keep[n - 1] = 1;
  // A closed loop is split at its midpoint so both halves have distinct endpoints.
  const ranges: [number, number][] =
    closed && n > 2
      ? [
          [0, n >> 1],
          [n >> 1, n - 1],
        ]
      : [[0, n - 1]];
  if (closed) keep[n >> 1] = 1;
  const toleranceSq = tolerance * tolerance;
  const stack = [...ranges];
  while (stack.length > 0) {
    const [a, b] = stack.pop()!;
    if (b - a < 2) continue;
    const dx = xs[b] - xs[a];
    const dy = ys[b] - ys[a];
    const lengthSq = dx * dx + dy * dy;
    let worst = -1;
    let worstDist = toleranceSq;
    for (let i = a + 1; i < b; i++) {
      let distSq: number;
      if (lengthSq === 0) {
        distSq = (xs[i] - xs[a]) ** 2 + (ys[i] - ys[a]) ** 2;
      } else {
        const cross = (xs[i] - xs[a]) * dy - (ys[i] - ys[a]) * dx;
        distSq = (cross * cross) / lengthSq;
      }
      if (distSq > worstDist) {
        worstDist = distSq;
        worst = i;
      }
    }
    if (worst >= 0) {
      keep[worst] = 1;
      stack.push([a, worst], [worst, b]);
    }
  }
  return keep;
}

export function vectorTransferables(data: VectorData): ArrayBuffer[] {
  return [
    data.chainPoints.buffer,
    data.chainOffsets.buffer,
    data.chainLeft.buffer,
    data.chainRight.buffer,
    data.chainClosed.buffer,
    data.ringEntries.buffer,
    data.regionRingOffsets.buffer,
  ] as ArrayBuffer[];
}
