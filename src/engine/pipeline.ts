import { distanceToRegionEdge, findLabelAnchors } from './anchors';
import { boxBlur } from './blur';
import { buildBeadPuzzle } from './beads';
import { LAB_CHANNELS, rgbToLab } from './color';
import type { PuzzleOptions } from './config';
import { enhanceLab } from './enhance';
import { kmeansLab } from './quantize';
import type { BoardColorId } from './boards';
import type { GridMaterial } from './materials';
import { orderPalette } from './palette';
import { paintBrand, paintPalette, snapToPaints, type PaintRef } from './paints';
import { labelComponents, mergeRegions } from './segment';
import { vectorTransferables, vectorize, type VectorData } from './vectorize';

const RGBA_STRIDE = 4;

interface PuzzleBase {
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
  /** Store paint per palette color, when colors were limited to a paint line. */
  paints?: PaintRef[];
  /** Theme id when colors were swapped for a surprise theme; the finished picture stays hidden until done. */
  surpriseTheme?: string;
  /** Set on photos of the day, whose picture stays hidden until done. */
  mystery?: boolean;
  /** Painted in realistic mode: any color goes anywhere and mistakes only count at the end. */
  realistic?: boolean;
}

/** True while painting should not reveal how the picture ends up. */
export function isSecretPicture(puzzle: Puzzle): boolean {
  return Boolean(puzzle.surpriseTheme || puzzle.mystery);
}

/** Outlined regions. Older saved paintings have no `kind`. */
export interface PaintPuzzle extends PuzzleBase {
  kind?: 'paint';
  /** Shared smoothed borders and per-region rings for resolution-independent rendering. */
  vector: VectorData;
}

/** One region per grid cell; width and height count cells, one pixel per cell. */
export interface BeadPuzzle extends PuzzleBase {
  kind: 'beads';
  /** Missing on grids made before materials existed, which were pearls. */
  material?: GridMaterial;
  /** Missing means the material's own board. */
  boardColor?: BoardColorId;
}

export type Puzzle = PaintPuzzle | BeadPuzzle;

export function buildPuzzle(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: PuzzleOptions,
): Puzzle {
  return options.kind === 'beads'
    ? buildBeadPuzzle(rgba, width, height, options)
    : buildPaintPuzzle(rgba, width, height, options);
}

function buildPaintPuzzle(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: PuzzleOptions,
): PaintPuzzle {
  const size = width * height;
  const blurred = boxBlur(rgba, width, height, options.blurRadius);

  const lab = new Float32Array(size * LAB_CHANNELS);
  for (let p = 0; p < size; p++) {
    const i = p * RGBA_STRIDE;
    rgbToLab(blurred[i], blurred[i + 1], blurred[i + 2], lab, p * LAB_CHANNELS);
  }

  enhanceLab(lab, size, options);

  const clusters = kmeansLab(lab, size, options.colorCount);
  const brand = paintBrand(options.paintBrand);
  const snapped = brand ? snapToPaints(lab, size, clusters.centers, brand) : null;
  const { centers, assignments } = snapped ?? clusters;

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

  const rawArea = new Int32Array(centers.length / LAB_CHANNELS);
  for (let c = 0; c < components.count; c++) rawArea[components.color[c]] += components.area[c];
  const ordered = orderPalette(centers, rawArea);
  const { colorCount, colorArea, remap } = ordered;
  let { palette } = ordered;
  let paints: PaintRef[] | undefined;
  if (snapped) {
    paints = new Array<PaintRef>(colorCount);
    snapped.paints.forEach((paint, raw) => {
      if (remap[raw] < colorCount) (paints as PaintRef[])[remap[raw]] = paint;
    });
    palette = paintPalette(paints);
  }

  const regionColor = new Uint8Array(components.count);
  for (let c = 0; c < components.count; c++) regionColor[c] = remap[components.color[c]];

  const vector = vectorize(components.labels, width, height, components.count);

  return {
    kind: 'paint',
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
    paints,
  };
}

export function puzzleTransferables(puzzle: Puzzle): ArrayBuffer[] {
  const vectorBuffers = puzzle.kind === 'beads' ? [] : vectorTransferables(puzzle.vector);
  return [
    puzzle.labels.buffer,
    puzzle.regionColor.buffer,
    puzzle.regionArea.buffer,
    puzzle.anchorX.buffer,
    puzzle.anchorY.buffer,
    puzzle.anchorRadius.buffer,
    puzzle.palette.buffer,
    puzzle.colorArea.buffer,
    ...vectorBuffers,
  ] as ArrayBuffer[];
}
