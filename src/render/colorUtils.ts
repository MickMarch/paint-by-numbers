const RGB_CHANNELS = 3;
const HEX_RADIX = 16;
const HEX_PAIR_LENGTH = 2;
const LUMA_RED = 0.299;
const LUMA_GREEN = 0.587;
const LUMA_BLUE = 0.114;
const LIGHT_BACKGROUND_LUMA = 150;

export const DARK_TEXT = '#1d1d22';
export const LIGHT_TEXT = '#ffffff';

export function paletteHex(palette: Uint8Array, index: number): string {
  const o = index * RGB_CHANNELS;
  return (
    '#' +
    [palette[o], palette[o + 1], palette[o + 2]]
      .map((v) => v.toString(HEX_RADIX).padStart(HEX_PAIR_LENGTH, '0'))
      .join('')
  );
}

export function contrastingText(palette: Uint8Array, index: number): string {
  const o = index * RGB_CHANNELS;
  return textOn([palette[o], palette[o + 1], palette[o + 2]]);
}

/** Dark or light text, whichever reads better on the color. */
export function textOn([red, green, blue]: readonly [number, number, number]): string {
  const luma = red * LUMA_RED + green * LUMA_GREEN + blue * LUMA_BLUE;
  return luma > LIGHT_BACKGROUND_LUMA ? DARK_TEXT : LIGHT_TEXT;
}
