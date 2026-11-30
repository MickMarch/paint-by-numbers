import { LAB_CHANNELS, labDistanceSq } from './color';
import {
  KMEANS_CONVERGENCE_DELTA,
  KMEANS_MAX_ITERATIONS,
  KMEANS_SAMPLE_LIMIT,
  KMEANS_SEED,
} from './config';

export interface KMeansResult {
  /** Cluster centers in LAB, length k * 3. */
  centers: Float32Array;
  /** Cluster index per pixel. */
  assignments: Uint8Array;
}

const MULBERRY_INCREMENT = 0x6d2b79f5;
const UINT32_RANGE = 4294967296;

/** Deterministic PRNG so the same image and settings always produce the same puzzle. */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + MULBERRY_INCREMENT) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE;
  };
}

function nearestCenter(data: Float32Array, offset: number, centers: Float32Array, k: number): number {
  let best = 0;
  let bestDist = Infinity;
  for (let c = 0; c < k; c++) {
    const d = labDistanceSq(data, offset, centers, c * LAB_CHANNELS);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

function copyColor(src: Float32Array, srcOffset: number, dst: Float32Array, dstOffset: number): void {
  dst[dstOffset] = src[srcOffset];
  dst[dstOffset + 1] = src[srcOffset + 1];
  dst[dstOffset + 2] = src[srcOffset + 2];
}

/** k-means++ seeding. */
function seedCenters(samples: Float32Array, count: number, k: number, random: () => number): Float32Array {
  const centers = new Float32Array(k * LAB_CHANNELS);
  const distSq = new Float64Array(count);
  const first = Math.floor(random() * count);
  copyColor(samples, first * LAB_CHANNELS, centers, 0);
  for (let s = 0; s < count; s++) {
    distSq[s] = labDistanceSq(samples, s * LAB_CHANNELS, centers, 0);
  }
  for (let c = 1; c < k; c++) {
    let total = 0;
    for (let s = 0; s < count; s++) total += distSq[s];
    let chosen = Math.floor(random() * count);
    if (total > 0) {
      let target = random() * total;
      for (let s = 0; s < count; s++) {
        target -= distSq[s];
        if (target <= 0) {
          chosen = s;
          break;
        }
      }
    }
    copyColor(samples, chosen * LAB_CHANNELS, centers, c * LAB_CHANNELS);
    for (let s = 0; s < count; s++) {
      const d = labDistanceSq(samples, s * LAB_CHANNELS, centers, c * LAB_CHANNELS);
      if (d < distSq[s]) distSq[s] = d;
    }
  }
  return centers;
}

export function kmeansLab(lab: Float32Array, pixelCount: number, k: number): KMeansResult {
  const random = createRandom(KMEANS_SEED);
  const stride = Math.max(1, Math.floor(pixelCount / KMEANS_SAMPLE_LIMIT));
  const sampleCount = Math.ceil(pixelCount / stride);
  const samples = new Float32Array(sampleCount * LAB_CHANNELS);
  for (let s = 0, p = 0; s < sampleCount; s++, p += stride) {
    copyColor(lab, p * LAB_CHANNELS, samples, s * LAB_CHANNELS);
  }

  const centers = seedCenters(samples, sampleCount, k, random);
  const sums = new Float64Array(k * LAB_CHANNELS);
  const counts = new Int32Array(k);
  const convergenceSq = KMEANS_CONVERGENCE_DELTA * KMEANS_CONVERGENCE_DELTA;

  for (let iteration = 0; iteration < KMEANS_MAX_ITERATIONS; iteration++) {
    sums.fill(0);
    counts.fill(0);
    let farthestSample = 0;
    let farthestDist = -1;
    for (let s = 0; s < sampleCount; s++) {
      const o = s * LAB_CHANNELS;
      const c = nearestCenter(samples, o, centers, k);
      const d = labDistanceSq(samples, o, centers, c * LAB_CHANNELS);
      if (d > farthestDist) {
        farthestDist = d;
        farthestSample = s;
      }
      sums[c * LAB_CHANNELS] += samples[o];
      sums[c * LAB_CHANNELS + 1] += samples[o + 1];
      sums[c * LAB_CHANNELS + 2] += samples[o + 2];
      counts[c]++;
    }

    let maxShiftSq = 0;
    let reseeded = false;
    for (let c = 0; c < k; c++) {
      const o = c * LAB_CHANNELS;
      if (counts[c] === 0) {
        const source = reseeded ? Math.floor(random() * sampleCount) : farthestSample;
        copyColor(samples, source * LAB_CHANNELS, centers, o);
        reseeded = true;
        maxShiftSq = Infinity;
        continue;
      }
      const l = sums[o] / counts[c];
      const a = sums[o + 1] / counts[c];
      const b = sums[o + 2] / counts[c];
      const shift = (l - centers[o]) ** 2 + (a - centers[o + 1]) ** 2 + (b - centers[o + 2]) ** 2;
      if (shift > maxShiftSq) maxShiftSq = shift;
      centers[o] = l;
      centers[o + 1] = a;
      centers[o + 2] = b;
    }
    if (maxShiftSq < convergenceSq) break;
  }

  const assignments = new Uint8Array(pixelCount);
  for (let p = 0; p < pixelCount; p++) {
    assignments[p] = nearestCenter(lab, p * LAB_CHANNELS, centers, k);
  }
  return { centers, assignments };
}
