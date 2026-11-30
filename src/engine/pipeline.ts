import { distanceToRegionEdge, findLabelAnchors } from './anchors';
import { boxBlur } from './blur';
import { LAB_CHANNELS, labToRgb, rgbToLab } from './color';
import type { PuzzleOptions } from './config';
import { enhanceLab } from './enhance';
import { kmeansLab } from './quantize';
import { labelComponents, mergeRegions } from './segment';
import { vectorTransferables, vectorize, type VectorData } from './vectorize';

const RGBA_STRIDE = 4;
const RGB_CHANNELS = 3;
const UNUSED_COLOR = 255;

export interface Puzzle {
  width: number;
  height: number;
  /** Region id per pixel. */
  labels: Int32Array;
  regionCount: number;
  /** Palette index per region. */
  regionColor: Uint8Array;
  regionArea: Int32Array;
  anchorX: Float32Array;
  anchorY: Float32Array;
  anchorRadius: Float32Array;
  /** Palette RGB triplets, ordered by total area descending. */
  palette: Uint8Array;
  colorCount: number;
  /** Total pixel area per palette color. */
  colorArea: Int32Array;
  /** Shared smoothed borders and per-region rings for resolution-independent rendering. */
  vector: VectorData;
}

export function buildPuzzle(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: PuzzleOptions,
): Puzzle {
  const size = width * height;
  const blurred = boxBlur(rgba, width, height, options.blurRadius);

  const lab = new Float32Array(size * LAB_CHANNELS);
  for (let p = 0; p < size; p++) {
    const i = p * RGBA_STRIDE;
    rgbToLab(blurred[i], blurred[i + 1], blurred[i + 2], lab, p * LAB_CHANNELS);
  }

  enhanceLab(lab, size, options.contrast, options.vibrance);

  const { centers, assignments } = kmeansLab(lab, size, options.colorCount);

  let components = labelComponents(assignments, width, height);
  const tooSmall = new Uint8Array(components.count);
  for (let c = 0; c < components.count; c++) {
    if (components.area[c] < options.minArea) tooSmall[c] = 1;
  }
  let colorIndex = mergeRegions(width, height, centers, components, tooSmall, options.minArea);
  components = labelComponents(colorIndex, width, height);

  let dist = distanceToRegionEdge(components.labels, width, height);
  let anchors = findLabelAnchors(components.labels, components.count, dist, width);

  const tooThin = new Uint8Array(components.count);
  let thinCount = 0;
  for (let c = 0; c < components.count; c++) {
    if (anchors.radius[c] < options.minRadius) {
      tooThin[c] = 1;
      thinCount++;
    }
  }
  if (thinCount > 0) {
    colorIndex = mergeRegions(width, height, centers, components, tooThin, options.minArea);
    components = labelComponents(colorIndex, width, height);
    dist = distanceToRegionEdge(components.labels, width, height);
    anchors = findLabelAnchors(components.labels, components.count, dist, width);
  }

  // Drop unused colors and number the rest by coverage, most common first.
  const k = options.colorCount;
  const rawArea = new Int32Array(k);
  for (let c = 0; c < components.count; c++) rawArea[components.color[c]] += components.area[c];
  const order = Array.from({ length: k }, (_, i) => i)
    .filter((i) => rawArea[i] > 0)
    .sort((a, b) => rawArea[b] - rawArea[a]);
  const remap = new Uint8Array(k).fill(UNUSED_COLOR);
  order.forEach((raw, index) => (remap[raw] = index));

  const colorCount = order.length;
  const palette = new Uint8Array(colorCount * RGB_CHANNELS);
  const colorArea = new Int32Array(colorCount);
  order.forEach((raw, index) => {
    const o = raw * LAB_CHANNELS;
    const [r, g, b] = labToRgb(centers[o], centers[o + 1], centers[o + 2]);
    palette[index * RGB_CHANNELS] = r;
    palette[index * RGB_CHANNELS + 1] = g;
    palette[index * RGB_CHANNELS + 2] = b;
    colorArea[index] = rawArea[raw];
  });

  const regionColor = new Uint8Array(components.count);
  for (let c = 0; c < components.count; c++) regionColor[c] = remap[components.color[c]];

  const vector = vectorize(components.labels, width, height, components.count);

  return {
    vector,
    width,
    height,
    labels: components.labels,
    regionCount: components.count,
    regionColor,
    regionArea: components.area,
    anchorX: anchors.x,
    anchorY: anchors.y,
    anchorRadius: anchors.radius,
    palette,
    colorCount,
    colorArea,
  };
}

export function puzzleTransferables(puzzle: Puzzle): ArrayBuffer[] {
  return [
    puzzle.labels.buffer,
    puzzle.regionColor.buffer,
    puzzle.regionArea.buffer,
    puzzle.anchorX.buffer,
    puzzle.anchorY.buffer,
    puzzle.anchorRadius.buffer,
    puzzle.palette.buffer,
    puzzle.colorArea.buffer,
    ...vectorTransferables(puzzle.vector),
  ] as ArrayBuffer[];
}
