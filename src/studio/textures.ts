/** Small procedural texture helpers for the 3D showcase. */

const HASH_X = 374761393;
const HASH_Y = 668265263;
const HASH_SEED = 2147483647;
const HASH_MIX = 1274126177;
const HASH_SHIFT = 13;
const UINT32_RANGE = 2 ** 32;
const LCG_MULTIPLIER = 1664525;
const LCG_INCREMENT = 1013904223;
const OCTAVE_GAIN = 0.5;
const OCTAVE_LACUNARITY = 2;
const NORMAL_MID = 127.5;
const RGBA = 4;
const OPAQUE = 255;

/** Repeatable pseudo-random numbers in [0, 1) from a seed. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, LCG_MULTIPLIER) + LCG_INCREMENT) >>> 0;
    return state / UINT32_RANGE;
  };
}

function lattice(x: number, y: number, seed: number): number {
  let hash = Math.imul(x, HASH_X) ^ Math.imul(y, HASH_Y) ^ Math.imul(seed, HASH_SEED);
  hash = Math.imul(hash ^ (hash >>> HASH_SHIFT), HASH_MIX);
  return ((hash ^ (hash >>> HASH_SHIFT)) >>> 0) / UINT32_RANGE;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Smooth value noise in [0, 1). */
export function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smooth(x - x0);
  const ty = smooth(y - y0);
  const top = lattice(x0, y0, seed) * (1 - tx) + lattice(x0 + 1, y0, seed) * tx;
  const bottom = lattice(x0, y0 + 1, seed) * (1 - tx) + lattice(x0 + 1, y0 + 1, seed) * tx;
  return top * (1 - ty) + bottom * ty;
}

/** Several layers of value noise, each finer and fainter, normalized to [0, 1). */
export function fractalNoise(x: number, y: number, seed: number, octaves: number): number {
  let sum = 0;
  let weight = 1;
  let total = 0;
  let frequency = 1;
  for (let octave = 0; octave < octaves; octave++) {
    sum += valueNoise(x * frequency, y * frequency, seed + octave) * weight;
    total += weight;
    weight *= OCTAVE_GAIN;
    frequency *= OCTAVE_LACUNARITY;
  }
  return sum / total;
}

/** Draws a tangent-space normal map from a height function sampled on a size x size grid. */
export function heightToNormalCanvas(
  size: number,
  strength: number,
  height: (x: number, y: number) => number,
): HTMLCanvasElement {
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) heights[y * size + x] = height(x, y);
  const at = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)];

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const length = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * RGBA;
      image.data[i] = (-dx / length + 1) * NORMAL_MID;
      image.data[i + 1] = (dy / length + 1) * NORMAL_MID;
      image.data[i + 2] = (1 / length + 1) * NORMAL_MID;
      image.data[i + 3] = OPAQUE;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
