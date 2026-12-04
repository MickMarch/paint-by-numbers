/** Color of the board under pixel art, showing between round pieces. Free to change at any time. */
export type BoardColorId =
  'natural' | 'white' | 'cream' | 'kraft' | 'pink' | 'mint' | 'sky' | 'gray' | 'navy' | 'black';

export interface BoardColorInfo {
  id: BoardColorId;
  label: string;
  /** Null keeps the material's own board: white pegboard, gray baseplate or rug canvas. */
  rgb: readonly [number, number, number] | null;
}

export const BOARD_COLORS: readonly BoardColorInfo[] = [
  { id: 'natural', label: 'Natural', rgb: null },
  { id: 'white', label: 'White', rgb: [250, 250, 252] },
  { id: 'cream', label: 'Cream', rgb: [242, 234, 214] },
  { id: 'kraft', label: 'Kraft', rgb: [196, 164, 122] },
  { id: 'pink', label: 'Pink', rgb: [246, 200, 212] },
  { id: 'mint', label: 'Mint', rgb: [190, 228, 210] },
  { id: 'sky', label: 'Sky', rgb: [184, 214, 240] },
  { id: 'gray', label: 'Gray', rgb: [140, 144, 152] },
  { id: 'navy', label: 'Navy', rgb: [32, 44, 80] },
  { id: 'black', label: 'Black', rgb: [24, 24, 28] },
];

export const DEFAULT_BOARD_COLOR: BoardColorId = 'natural';

export function boardColorInfo(id: string | undefined): BoardColorInfo {
  return BOARD_COLORS.find((info) => info.id === id) ?? BOARD_COLORS[0];
}
