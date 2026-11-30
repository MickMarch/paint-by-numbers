const RGBA_STRIDE = 4;
const RGB_CHANNELS = 3;

function blurPass(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
  horizontal: boolean,
): void {
  const window = radius * 2 + 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = -radius; k <= radius; k++) {
        const sx = horizontal ? Math.min(width - 1, Math.max(0, x + k)) : x;
        const sy = horizontal ? y : Math.min(height - 1, Math.max(0, y + k));
        const i = (sy * width + sx) * RGBA_STRIDE;
        r += src[i];
        g += src[i + 1];
        b += src[i + 2];
      }
      const o = (y * width + x) * RGBA_STRIDE;
      dst[o] = r / window;
      dst[o + 1] = g / window;
      dst[o + 2] = b / window;
      dst[o + RGB_CHANNELS] = src[o + RGB_CHANNELS];
    }
  }
}

/** Separable box blur on RGBA data. Returns the input untouched when radius is 0. */
export function boxBlur(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): Uint8ClampedArray {
  if (radius <= 0) return rgba;
  const temp = new Uint8ClampedArray(rgba.length);
  const out = new Uint8ClampedArray(rgba.length);
  blurPass(rgba, temp, width, height, radius, true);
  blurPass(temp, out, width, height, radius, false);
  return out;
}
