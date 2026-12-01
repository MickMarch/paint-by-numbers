const OUTLINE = '#1d1d22';
const HIGHLIGHT = '#ffffff';
const HANDLE_WOOD = '#a8743f';
const FERRULE_METAL = '#c9ccd4';
const CURSOR_SIZE = 32;
const BRUSH_HOTSPOT = { x: 3, y: 29 };
const HAND_HOTSPOT = { x: 16, y: 16 };

function svgCursor(body: string, hotspot: { x: number; y: number }, fallback: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CURSOR_SIZE}" height="${CURSOR_SIZE}" viewBox="0 0 ${CURSOR_SIZE} ${CURSOR_SIZE}">${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hotspot.x} ${hotspot.y}, ${fallback}`;
}

/** Brush whose bristles show the currently selected paint color. */
export function brushCursor(paintHex: string): string {
  const handle = 'M28 4 L17 15';
  const ferrule = 'M17 15 L14 18';
  const bristles = 'M12.5 16.5 L15.5 19.5 C15 24 10 28 3 29 C4 22 8 17.5 12.5 16.5 Z';
  return svgCursor(
    `<g fill="none" stroke-linecap="round">` +
      `<path d="${handle}" stroke="${HIGHLIGHT}" stroke-width="8"/>` +
      `<path d="${ferrule}" stroke="${HIGHLIGHT}" stroke-width="9"/>` +
      `<path d="${handle}" stroke="${OUTLINE}" stroke-width="6"/>` +
      `<path d="${ferrule}" stroke="${OUTLINE}" stroke-width="7"/>` +
      `<path d="${handle}" stroke="${HANDLE_WOOD}" stroke-width="3.5"/>` +
      `<path d="${ferrule}" stroke="${FERRULE_METAL}" stroke-width="4.5" stroke-linecap="butt"/>` +
      `</g>` +
      `<path d="${bristles}" fill="${paintHex}" stroke="${OUTLINE}" stroke-width="1.5" stroke-linejoin="round" paint-order="stroke"/>` +
      `<path d="${bristles}" fill="none" stroke="${HIGHLIGHT}" stroke-width="0.75" stroke-linejoin="round" transform="translate(0.6 -0.6)" opacity="0.6"/>`,
    BRUSH_HOTSPOT,
    'crosshair',
  );
}

function handCursor(fingerTop: number, fallback: string): string {
  const fingers = [
    { x: 10.5, top: fingerTop + 2 },
    { x: 14.5, top: fingerTop },
    { x: 18.5, top: fingerTop + 1 },
    { x: 22.5, top: fingerTop + 3 },
  ];
  const fingerPaths = fingers.map((f) => `M${f.x} ${f.top} L${f.x} 17`).join(' ');
  const thumb = 'M6.5 16 L10 21';
  const palm = '<rect x="8" y="13" width="17" height="14" rx="6"/>';
  return svgCursor(
    `<g stroke-linecap="round" fill="none">` +
      `<path d="${fingerPaths} ${thumb}" stroke="${OUTLINE}" stroke-width="5.5"/>` +
      `</g>` +
      `<g fill="${OUTLINE}" transform="translate(-1.25 -1.25) scale(1.08)">${palm}</g>` +
      `<g stroke-linecap="round" fill="none">` +
      `<path d="${fingerPaths} ${thumb}" stroke="${HIGHLIGHT}" stroke-width="3"/>` +
      `</g>` +
      `<g fill="${HIGHLIGHT}" transform="translate(1.25 1.25) scale(0.92)">${palm}</g>`,
    HAND_HOTSPOT,
    fallback,
  );
}

const OPEN_FINGER_TOP = 5;
const CLOSED_FINGER_TOP = 11;

export const PAN_CURSOR = handCursor(OPEN_FINGER_TOP, 'grab');
export const PANNING_CURSOR = handCursor(CLOSED_FINGER_TOP, 'grabbing');

/** Values for a view's data-cursor attribute, matched in styles.css. */
export const CURSOR_PAINT = 'paint';
export const CURSOR_PAN = 'pan';

/** CSS custom properties that drive the paint and pan cursors of a board view. */
export function boardCursorVariables(paintHex: string): Record<string, string> {
  return {
    '--paint-cursor': brushCursor(paintHex),
    '--pan-cursor': PAN_CURSOR,
    '--panning-cursor': PANNING_CURSOR,
  };
}
