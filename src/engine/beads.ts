import { LAB_CHANNELS, rgbToLab } from './color';
import { beadGridSize, type PuzzleOptions } from './config';
import { enhanceLab } from './enhance';
import { orderPalette } from './palette';
import type { BeadPuzzle } from './pipeline';
import { kmeansLab } from './quantize';

const RGBA_STRIDE = 4;
const HALF = 0.5;
const CELL_RADIUS = 0.5;

/**
 * Averages the photo into a bead grid, then reduces the cells to a palette. The shorter
 * side gets exactly `beadShortSide` cells; the longer side is centered and cropped.
 */
export function buildBeadPuzzle(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: PuzzleOptions,
): BeadPuzzle {
  const { columns, rows } = beadGridSize(width, height, options.beadShortSide);
  const cellSize = Math.min(width, height) / options.beadShortSide;
  const offsetX = (width - columns * cellSize) * HALF;
  const offsetY = (height - rows * cellSize) * HALF;
  const cellCount = columns * rows;

  const lab = new Float32Array(cellCount * LAB_CHANNELS);
  for (let row = 0; row < rows; row++) {
    const y0 = Math.min(height - 1, Math.floor(offsetY + row * cellSize));
    const y1 = Math.max(y0 + 1, Math.min(height, Math.floor(offsetY + (row + 1) * cellSize)));
    for (let column = 0; column < columns; column++) {
      const x0 = Math.min(width - 1, Math.floor(offsetX + column * cellSize));
      const x1 = Math.max(x0 + 1, Math.min(width, Math.floor(offsetX + (column + 1) * cellSize)));
      let r = 0;
      let g = 0;
      let b = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * width + x) * RGBA_STRIDE;
          r += rgba[i];
          g += rgba[i + 1];
          b += rgba[i + 2];
        }
      }
      const samples = (x1 - x0) * (y1 - y0);
      // rgbToLab reads lookup tables indexed by whole channel values.
      const cellLab = (row * columns + column) * LAB_CHANNELS;
      rgbToLab(Math.round(r / samples), Math.round(g / samples), Math.round(b / samples), lab, cellLab);
    }
  }

  enhanceLab(lab, cellCount, options);
  const { centers, assignments } = kmeansLab(lab, cellCount, options.colorCount);

  const rawArea = new Int32Array(options.colorCount);
  for (let cell = 0; cell < cellCount; cell++) rawArea[assignments[cell]]++;
  const { colorCount, palette, colorArea, remap } = orderPalette(centers, rawArea);

  const labels = new Int32Array(cellCount);
  const regionColor = new Uint8Array(cellCount);
  const regionArea = new Int32Array(cellCount).fill(1);
  const anchorX = new Float32Array(cellCount);
  const anchorY = new Float32Array(cellCount);
  const anchorRadius = new Float32Array(cellCount).fill(CELL_RADIUS);
  for (let cell = 0; cell < cellCount; cell++) {
    labels[cell] = cell;
    regionColor[cell] = remap[assignments[cell]];
    anchorX[cell] = (cell % columns) + HALF;
    anchorY[cell] = Math.floor(cell / columns) + HALF;
  }

  return {
    kind: 'beads',
    material: options.material,
    width: columns,
    height: rows,
    labels,
    regionCount: cellCount,
    regionColor,
    regionArea,
    anchorX,
    anchorY,
    anchorRadius,
    palette,
    colorCount,
    colorArea,
  };
}
