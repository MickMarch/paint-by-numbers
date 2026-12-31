/** Pointer travel (CSS px) beyond which a press becomes a drag instead of a tap. Touch has its own, see swipe.ts. */
export const TAP_SLOP_PX = 8;

export const WHEEL_ZOOM_SENSITIVITY = 0.0015;
export const WHEEL_LINE_HEIGHT_PX = 16;
export const WHEEL_PAGE_HEIGHT_PX = 800;

export const KEY_ZOOM_FACTOR = 1.25;
export const KEY_PAN_PX = 60;

/** Lowest zoom, relative to fit-to-screen. */
export const MIN_ZOOM_OF_FIT = 0.5;
/** Highest zoom, in screen px per image px. */
export const MAX_SCREEN_PX_PER_IMAGE_PX = 32;

export const FIT_PADDING_PX = 16;
/** Minimum content kept on screen while panning. */
export const PAN_KEEP_VISIBLE_PX = 48;
