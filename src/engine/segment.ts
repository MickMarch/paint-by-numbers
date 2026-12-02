import { LAB_CHANNELS, labDistanceSq } from './color';

const UNLABELED = -1;
const NO_MEMBER = -1;

export interface Components {
  /** Component id per pixel. */
  labels: Int32Array;
  count: number;
  /** Color index per component. */
  color: Int32Array;
  /** Pixel area per component. */
  area: Int32Array;
}

/** 4-connected component labeling over a color index map. */
export function labelComponents(colorIndex: Uint8Array, width: number, height: number): Components {
  const size = width * height;
  const labels = new Int32Array(size).fill(UNLABELED);
  const stack = new Int32Array(size);
  const colors: number[] = [];
  const areas: number[] = [];
  let count = 0;

  for (let seed = 0; seed < size; seed++) {
    if (labels[seed] !== UNLABELED) continue;
    const color = colorIndex[seed];
    let top = 0;
    let area = 0;
    stack[top++] = seed;
    labels[seed] = count;
    while (top > 0) {
      const p = stack[--top];
      area++;
      const x = p % width;
      if (x > 0 && labels[p - 1] === UNLABELED && colorIndex[p - 1] === color) {
        labels[p - 1] = count;
        stack[top++] = p - 1;
      }
      if (x < width - 1 && labels[p + 1] === UNLABELED && colorIndex[p + 1] === color) {
        labels[p + 1] = count;
        stack[top++] = p + 1;
      }
      if (p >= width && labels[p - width] === UNLABELED && colorIndex[p - width] === color) {
        labels[p - width] = count;
        stack[top++] = p - width;
      }
      if (p + width < size && labels[p + width] === UNLABELED && colorIndex[p + width] === color) {
        labels[p + width] = count;
        stack[top++] = p + width;
      }
    }
    colors.push(color);
    areas.push(area);
    count++;
  }

  return { labels, count, color: Int32Array.from(colors), area: Int32Array.from(areas) };
}

/**
 * Merges flagged components (and any merge result still under minArea) into the
 * neighbor with the closest color. Returns the updated color index map.
 */
export function mergeRegions(
  width: number,
  height: number,
  centers: Float32Array,
  components: Components,
  needsMerge: Uint8Array,
  minArea: number,
): Uint8Array {
  const { labels, count } = components;
  const size = width * height;

  // Pixel lists per component in CSR layout.
  const start = new Int32Array(count + 1);
  for (let p = 0; p < size; p++) start[labels[p] + 1]++;
  for (let c = 0; c < count; c++) start[c + 1] += start[c];
  const cursor = start.slice(0, count);
  const pixels = new Int32Array(size);
  for (let p = 0; p < size; p++) pixels[cursor[labels[p]]++] = p;

  const parent = new Int32Array(count);
  for (let c = 0; c < count; c++) parent[c] = c;
  const area = components.area.slice();
  const color = components.color.slice();
  const memberNext = new Int32Array(count).fill(NO_MEMBER);
  const memberTail = new Int32Array(count);
  for (let c = 0; c < count; c++) memberTail[c] = c;

  const find = (c: number): number => {
    let root = c;
    while (parent[root] !== root) root = parent[root];
    while (parent[c] !== root) {
      const next = parent[c];
      parent[c] = root;
      c = next;
    }
    return root;
  };

  const queue: number[] = [];
  for (let c = 0; c < count; c++) if (needsMerge[c]) queue.push(c);
  queue.sort((a, b) => area[a] - area[b]);

  const border = new Map<number, number>();
  for (let qi = 0; qi < queue.length; qi++) {
    const region = queue[qi];
    if (find(region) !== region) continue;
    if (!needsMerge[region] && area[region] >= minArea) continue;

    border.clear();
    for (let m = region; m !== NO_MEMBER; m = memberNext[m]) {
      for (let i = start[m]; i < start[m + 1]; i++) {
        const p = pixels[i];
        const x = p % width;
        const neighbors = [
          x > 0 ? p - 1 : -1,
          x < width - 1 ? p + 1 : -1,
          p >= width ? p - width : -1,
          p + width < size ? p + width : -1,
        ];
        for (const q of neighbors) {
          if (q < 0) continue;
          const root = find(labels[q]);
          if (root !== region) border.set(root, (border.get(root) ?? 0) + 1);
        }
      }
    }
    if (border.size === 0) continue;

    let target = -1;
    let targetDist = Infinity;
    let targetBorder = 0;
    for (const [candidate, shared] of border) {
      const d = labDistanceSq(centers, color[region] * LAB_CHANNELS, centers, color[candidate] * LAB_CHANNELS);
      if (d < targetDist || (d === targetDist && shared > targetBorder)) {
        target = candidate;
        targetDist = d;
        targetBorder = shared;
      }
    }

    parent[region] = target;
    memberNext[memberTail[target]] = region;
    memberTail[target] = memberTail[region];
    area[target] += area[region];
    needsMerge[region] = 0;
    if (area[target] < minArea) queue.push(target);
  }

  const result = new Uint8Array(size);
  for (let p = 0; p < size; p++) result[p] = color[find(labels[p])];
  return result;
}

const CHAMFER_ORTHOGONAL = 3;
const CHAMFER_DIAGONAL = 4;
const UNREACHED = 1 << 29;
/** Two forward and backward sweeps let reach wrap around concave region outlines. */
const REACH_SWEEPS = 2;

/**
 * Morphological opening of every region by a disk: parts of a region that no disk of the
 * given radius fits inside (thin tendrils, narrow necks, sharp points) go to the nearest
 * neighboring region. Regions too small for the disk disappear entirely. Distances are
 * chamfer units, three per pixel, from distanceToRegionEdge.
 */
export function openRegions(
  colorIndex: Uint8Array,
  labels: Int32Array,
  edgeDistance: Int32Array,
  width: number,
  height: number,
  radiusPx: number,
): Uint8Array {
  const size = width * height;
  const radius = Math.round(radiusPx * CHAMFER_ORTHOGONAL);

  // Distance from each pixel to a disk center of its own region, measured inside the region.
  const reach = new Int32Array(size);
  for (let p = 0; p < size; p++) reach[p] = edgeDistance[p] >= radius ? 0 : UNREACHED;
  const relax = (p: number, q: number, step: number) => {
    if (labels[q] === labels[p] && reach[q] + step < reach[p]) reach[p] = reach[q] + step;
  };
  for (let sweep = 0; sweep < REACH_SWEEPS; sweep++) {
    for (let y = 0, p = 0; y < height; y++) {
      for (let x = 0; x < width; x++, p++) {
        if (x > 0) relax(p, p - 1, CHAMFER_ORTHOGONAL);
        if (y > 0) {
          relax(p, p - width, CHAMFER_ORTHOGONAL);
          if (x > 0) relax(p, p - width - 1, CHAMFER_DIAGONAL);
          if (x < width - 1) relax(p, p - width + 1, CHAMFER_DIAGONAL);
        }
      }
    }
    for (let y = height - 1, p = size - 1; y >= 0; y--) {
      for (let x = width - 1; x >= 0; x--, p--) {
        if (x < width - 1) relax(p, p + 1, CHAMFER_ORTHOGONAL);
        if (y < height - 1) {
          relax(p, p + width, CHAMFER_ORTHOGONAL);
          if (x < width - 1) relax(p, p + width + 1, CHAMFER_DIAGONAL);
          if (x > 0) relax(p, p + width - 1, CHAMFER_DIAGONAL);
        }
      }
    }
  }

  // Uncovered pixels take the color of the nearest covered pixel, spreading outward in rings.
  const result = colorIndex.slice();
  const covered = new Uint8Array(size);
  let frontier: number[] = [];
  for (let p = 0; p < size; p++) {
    if (reach[p] <= radius) {
      covered[p] = 1;
      frontier.push(p);
    }
  }
  if (frontier.length === 0) return result;
  while (frontier.length > 0) {
    const next: number[] = [];
    for (const p of frontier) {
      const x = p % width;
      const neighbors = [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, p - width, p + width];
      for (const q of neighbors) {
        if (q < 0 || q >= size || covered[q]) continue;
        covered[q] = 1;
        result[q] = result[p];
        next.push(q);
      }
    }
    frontier = next;
  }
  return result;
}
