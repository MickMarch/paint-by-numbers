import { LAB_CHANNELS, labToRgb } from './color';

const RGB_CHANNELS = 3;
const UNUSED_COLOR = 255;

export interface OrderedPalette {
  colorCount: number;
  palette: Uint8Array;
  colorArea: Int32Array;
  /** Raw cluster index to final palette index; unused clusters map to UNUSED_COLOR. */
  remap: Uint8Array;
}

/** Drops unused clusters and numbers the rest by coverage, most common first. */
export function orderPalette(centers: Float32Array, rawArea: Int32Array): OrderedPalette {
  const k = rawArea.length;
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
  return { colorCount, palette, colorArea, remap };
}
