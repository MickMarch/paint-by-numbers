import americana from '../data/paints/americana.json';
import appleBarrel from '../data/paints/apple-barrel.json';
import { LAB_CHANNELS, labDistanceSq, rgbToLab } from './color';

/** Store paint lines a painting's colors can be limited to. */
export type PaintBrandId = 'apple-barrel' | 'americana';

interface PaintFile {
  brand: string;
  paints: { code: string; name: string; hex: string }[];
}

export interface PaintBrand {
  id: PaintBrandId;
  label: string;
  /** Fits a phone-width option button. */
  shortLabel: string;
  /** Where the paint is easy to buy, for the shopping hint. */
  stores: string;
  file: PaintFile;
}

export const PAINT_BRANDS: readonly PaintBrand[] = [
  { id: 'apple-barrel', label: 'Apple Barrel', shortLabel: 'Apple Barrel', stores: 'Michaels, Walmart, Amazon', file: appleBarrel },
  { id: 'americana', label: 'DecoArt Americana', shortLabel: 'Americana', stores: 'Michaels, Amazon', file: americana },
];

export function paintBrand(id: string | null | undefined): PaintBrand | null {
  return PAINT_BRANDS.find((brand) => brand.id === id) ?? null;
}

/** One store paint, saved with the painting so later data updates never change it. */
export interface PaintRef {
  brand: string;
  code: string;
  name: string;
  hex: string;
}

const RGB_CHANNELS = 3;
const HEX_RADIX = 16;
const HEX_PREFIX_LENGTH = 1;
const HEX_CHANNEL_LENGTH = 2;
/** How much further (Delta E) a second-choice paint may be before two colors share one bottle. */
const SECOND_CHOICE_EXTRA_DELTA_E = 6;

export function hexToRgb(hex: string): [number, number, number] {
  const channel = (i: number) =>
    parseInt(hex.slice(HEX_PREFIX_LENGTH + i * HEX_CHANNEL_LENGTH, HEX_PREFIX_LENGTH + (i + 1) * HEX_CHANNEL_LENGTH), HEX_RADIX);
  return [channel(0), channel(1), channel(2)];
}

export interface PaintSnap {
  /** LAB of each chosen paint, in the order of `paints`. */
  centers: Float32Array;
  /** Chosen paint index per pixel. */
  assignments: Uint8Array;
  paints: PaintRef[];
}

/**
 * Replaces free colors with the nearest store paints. Each cluster center picks its closest
 * paint; clusters that pick the same paint merge. Every pixel then takes the closest of the
 * chosen paints, so no area ends up with a paint that is not the best one available.
 */
export function snapToPaints(lab: Float32Array, pixelCount: number, centers: Float32Array, brand: PaintBrand): PaintSnap {
  const all = brand.file.paints;
  const paintLab = new Float32Array(all.length * LAB_CHANNELS);
  all.forEach((paint, i) => {
    const [r, g, b] = hexToRgb(paint.hex);
    rgbToLab(r, g, b, paintLab, i * LAB_CHANNELS);
  });

  const chosen: number[] = [];
  const centerCount = centers.length / LAB_CHANNELS;
  for (let c = 0; c < centerCount; c++) {
    const ranked = all
      .map((_, p) => ({ p, distance: labDistanceSq(centers, c * LAB_CHANNELS, paintLab, p * LAB_CHANNELS) }))
      .sort((x, y) => x.distance - y.distance);
    const nearest = ranked[0];
    if (chosen.includes(nearest.p)) {
      // Keep the color distinct with another bottle when one is nearly as close.
      const limit = (Math.sqrt(nearest.distance) + SECOND_CHOICE_EXTRA_DELTA_E) ** 2;
      const alternative = ranked.find((entry) => !chosen.includes(entry.p) && entry.distance <= limit);
      if (alternative) chosen.push(alternative.p);
    } else {
      chosen.push(nearest.p);
    }
  }

  const snappedCenters = new Float32Array(chosen.length * LAB_CHANNELS);
  chosen.forEach((paint, i) => {
    for (let channel = 0; channel < LAB_CHANNELS; channel++) {
      snappedCenters[i * LAB_CHANNELS + channel] = paintLab[paint * LAB_CHANNELS + channel];
    }
  });

  const assignments = new Uint8Array(pixelCount);
  for (let p = 0; p < pixelCount; p++) {
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < chosen.length; i++) {
      const distance = labDistanceSq(lab, p * LAB_CHANNELS, snappedCenters, i * LAB_CHANNELS);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    }
    assignments[p] = best;
  }

  const paints = chosen.map((index) => ({ brand: brand.file.brand, ...pick(all[index]) }));
  return { centers: snappedCenters, assignments, paints };
}

function pick(paint: PaintFile['paints'][number]): Omit<PaintRef, 'brand'> {
  return { code: paint.code, name: paint.name, hex: paint.hex };
}

/** Writes each paint's exact color into a palette, so the screen shows the bottle's color. */
export function paintPalette(paints: readonly PaintRef[]): Uint8Array {
  const palette = new Uint8Array(paints.length * RGB_CHANNELS);
  paints.forEach((paint, i) => palette.set(hexToRgb(paint.hex), i * RGB_CHANNELS));
  return palette;
}
