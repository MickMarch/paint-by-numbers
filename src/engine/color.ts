const SRGB_MAX = 255;
const SRGB_LINEAR_CUTOFF = 0.04045;
const SRGB_ENCODED_CUTOFF = 0.0031308;
const SRGB_LINEAR_SLOPE = 12.92;
const SRGB_OFFSET = 0.055;
const SRGB_GAMMA = 2.4;

const D65_WHITE_X = 0.95047;
const D65_WHITE_Y = 1.0;
const D65_WHITE_Z = 1.08883;

const LAB_EPSILON = 216 / 24389;
const LAB_KAPPA = 24389 / 27;
const LAB_L_SCALE = 116;
const LAB_L_OFFSET = 16;
const LAB_A_SCALE = 500;
const LAB_B_SCALE = 200;

// sRGB (D65) linear RGB <-> XYZ matrices, row-major.
const RGB_TO_XYZ = [
  0.4124564, 0.3575761, 0.1804375,
  0.2126729, 0.7151522, 0.072175,
  0.0193339, 0.119192, 0.9503041,
] as const;
const XYZ_TO_RGB = [
  3.2404542, -1.5371385, -0.4985314,
  -0.969266, 1.8760108, 0.041556,
  0.0556434, -0.2040259, 1.0572252,
] as const;

const LINEAR_LUT = (() => {
  const lut = new Float32Array(SRGB_MAX + 1);
  for (let i = 0; i <= SRGB_MAX; i++) {
    const c = i / SRGB_MAX;
    lut[i] =
      c <= SRGB_LINEAR_CUTOFF
        ? c / SRGB_LINEAR_SLOPE
        : ((c + SRGB_OFFSET) / (1 + SRGB_OFFSET)) ** SRGB_GAMMA;
  }
  return lut;
})();

function labF(t: number): number {
  return t > LAB_EPSILON ? Math.cbrt(t) : (LAB_KAPPA * t + LAB_L_OFFSET) / LAB_L_SCALE;
}

function labFInverse(f: number): number {
  const cubed = f * f * f;
  return cubed > LAB_EPSILON ? cubed : (LAB_L_SCALE * f - LAB_L_OFFSET) / LAB_KAPPA;
}

function encodeSrgb(linear: number): number {
  const encoded =
    linear <= SRGB_ENCODED_CUTOFF
      ? linear * SRGB_LINEAR_SLOPE
      : (1 + SRGB_OFFSET) * linear ** (1 / SRGB_GAMMA) - SRGB_OFFSET;
  return Math.round(Math.min(1, Math.max(0, encoded)) * SRGB_MAX);
}

export const LAB_CHANNELS = 3;

export function rgbToLab(r: number, g: number, b: number, out: Float32Array, offset: number): void {
  const lr = LINEAR_LUT[r];
  const lg = LINEAR_LUT[g];
  const lb = LINEAR_LUT[b];
  const x = (lr * RGB_TO_XYZ[0] + lg * RGB_TO_XYZ[1] + lb * RGB_TO_XYZ[2]) / D65_WHITE_X;
  const y = (lr * RGB_TO_XYZ[3] + lg * RGB_TO_XYZ[4] + lb * RGB_TO_XYZ[5]) / D65_WHITE_Y;
  const z = (lr * RGB_TO_XYZ[6] + lg * RGB_TO_XYZ[7] + lb * RGB_TO_XYZ[8]) / D65_WHITE_Z;
  const fx = labF(x);
  const fy = labF(y);
  const fz = labF(z);
  out[offset] = LAB_L_SCALE * fy - LAB_L_OFFSET;
  out[offset + 1] = LAB_A_SCALE * (fx - fy);
  out[offset + 2] = LAB_B_SCALE * (fy - fz);
}

/** Linear sRGB, unclamped, so callers can tell whether a LAB color is displayable. */
function labToLinearRgb(l: number, a: number, b: number): [number, number, number] {
  const fy = (l + LAB_L_OFFSET) / LAB_L_SCALE;
  const fx = fy + a / LAB_A_SCALE;
  const fz = fy - b / LAB_B_SCALE;
  const x = labFInverse(fx) * D65_WHITE_X;
  const y = labFInverse(fy) * D65_WHITE_Y;
  const z = labFInverse(fz) * D65_WHITE_Z;
  return [
    x * XYZ_TO_RGB[0] + y * XYZ_TO_RGB[1] + z * XYZ_TO_RGB[2],
    x * XYZ_TO_RGB[3] + y * XYZ_TO_RGB[4] + z * XYZ_TO_RGB[5],
    x * XYZ_TO_RGB[6] + y * XYZ_TO_RGB[7] + z * XYZ_TO_RGB[8],
  ];
}

export function labToRgb(l: number, a: number, b: number): [number, number, number] {
  const [r, g, bl] = labToLinearRgb(l, a, b);
  return [encodeSrgb(r), encodeSrgb(g), encodeSrgb(bl)];
}

export function isLabInGamut(l: number, a: number, b: number): boolean {
  return labToLinearRgb(l, a, b).every((channel) => channel >= 0 && channel <= 1);
}

export function labDistanceSq(a: Float32Array, aOffset: number, b: Float32Array, bOffset: number): number {
  const dl = a[aOffset] - b[bOffset];
  const da = a[aOffset + 1] - b[bOffset + 1];
  const db = a[aOffset + 2] - b[bOffset + 2];
  return dl * dl + da * da + db * db;
}
