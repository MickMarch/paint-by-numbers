const CHAMFER_ORTHOGONAL = 3;
const CHAMFER_DIAGONAL = 4;
const DISTANCE_INFINITY = 1 << 29;

/** Chamfer (3-4) distance from each pixel to the nearest edge of its own region. */
export function distanceToRegionEdge(labels: Int32Array, width: number, height: number): Int32Array {
  const size = width * height;
  const dist = new Int32Array(size);

  for (let y = 0, p = 0; y < height; y++) {
    for (let x = 0; x < width; x++, p++) {
      const l = labels[p];
      const onEdge =
        x === 0 ||
        y === 0 ||
        x === width - 1 ||
        y === height - 1 ||
        labels[p - 1] !== l ||
        labels[p + 1] !== l ||
        labels[p - width] !== l ||
        labels[p + width] !== l;
      dist[p] = onEdge ? CHAMFER_ORTHOGONAL : DISTANCE_INFINITY;
    }
  }

  for (let y = 0, p = 0; y < height; y++) {
    for (let x = 0; x < width; x++, p++) {
      let d = dist[p];
      if (x > 0) d = Math.min(d, dist[p - 1] + CHAMFER_ORTHOGONAL);
      if (y > 0) {
        d = Math.min(d, dist[p - width] + CHAMFER_ORTHOGONAL);
        if (x > 0) d = Math.min(d, dist[p - width - 1] + CHAMFER_DIAGONAL);
        if (x < width - 1) d = Math.min(d, dist[p - width + 1] + CHAMFER_DIAGONAL);
      }
      dist[p] = d;
    }
  }

  for (let y = height - 1, p = size - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--, p--) {
      let d = dist[p];
      if (x < width - 1) d = Math.min(d, dist[p + 1] + CHAMFER_ORTHOGONAL);
      if (y < height - 1) {
        d = Math.min(d, dist[p + width] + CHAMFER_ORTHOGONAL);
        if (x < width - 1) d = Math.min(d, dist[p + width + 1] + CHAMFER_DIAGONAL);
        if (x > 0) d = Math.min(d, dist[p + width - 1] + CHAMFER_DIAGONAL);
      }
      dist[p] = d;
    }
  }

  return dist;
}

export interface LabelAnchors {
  x: Float32Array;
  y: Float32Array;
  /** Largest inscribed radius in pixels; drives label size and visibility. */
  radius: Float32Array;
}

/**
 * Pixels at least this fraction of a region's maximum depth count as "deep enough".
 * Among them the label goes nearest the region centroid, so uniform-width shapes
 * such as long bands get a centered number instead of one at their first scanned end.
 */
const ANCHOR_DEPTH_RATIO = 0.85;

/** Places each region's label at a deep interior point, preferring the region's middle. */
export function findLabelAnchors(
  labels: Int32Array,
  regionCount: number,
  dist: Int32Array,
  width: number,
): LabelAnchors {
  const maxDist = new Int32Array(regionCount);
  const sumX = new Float64Array(regionCount);
  const sumY = new Float64Array(regionCount);
  const count = new Int32Array(regionCount);
  for (let p = 0; p < labels.length; p++) {
    const l = labels[p];
    if (dist[p] > maxDist[l]) maxDist[l] = dist[p];
    sumX[l] += p % width;
    sumY[l] += Math.floor(p / width);
    count[l]++;
  }

  const bestPixel = new Int32Array(regionCount).fill(-1);
  const bestDist = new Int32Array(regionCount);
  const bestCenterDistSq = new Float64Array(regionCount).fill(Infinity);
  for (let p = 0; p < labels.length; p++) {
    const l = labels[p];
    if (dist[p] < maxDist[l] * ANCHOR_DEPTH_RATIO) continue;
    const dx = (p % width) - sumX[l] / count[l];
    const dy = Math.floor(p / width) - sumY[l] / count[l];
    const centerDistSq = dx * dx + dy * dy;
    if (centerDistSq < bestCenterDistSq[l]) {
      bestCenterDistSq[l] = centerDistSq;
      bestPixel[l] = p;
      bestDist[l] = dist[p];
    }
  }
  const x = new Float32Array(regionCount);
  const y = new Float32Array(regionCount);
  const radius = new Float32Array(regionCount);
  const pixelCenter = 0.5;
  for (let r = 0; r < regionCount; r++) {
    x[r] = (bestPixel[r] % width) + pixelCenter;
    y[r] = Math.floor(bestPixel[r] / width) + pixelCenter;
    radius[r] = bestDist[r] / CHAMFER_ORTHOGONAL;
  }
  return { x, y, radius };
}
