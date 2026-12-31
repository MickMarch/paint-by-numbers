import type { Ref } from 'react';
import type { Puzzle } from '../engine/pipeline';
import { BLANK, isMistake } from '../engine/realistic';
import type { DisplayState, ViewMode } from '../render/raster';

export const NO_REGION = -1;

/** Lets pieces dragged from the palette find and preview their drop spot. Bead boards only. */
export interface BoardHandle {
  /** Region under a viewport point, or NO_REGION. */
  regionAtClient(clientX: number, clientY: number): number;
  /** On-screen size of one grid cell in CSS px. */
  cellScreenSize(): number;
  /** Outlines the region a dragged piece would land on; NO_REGION clears it. */
  setDropTarget(region: number): void;
}

/** Set on realistic boards, where the brush paints any area in any color. */
export interface RealisticView {
  painted: Uint8Array;
  erasing: boolean;
  /** Once submitted the picture is final: no numbers, outlines or painting. */
  submitted: boolean;
}

/** Shared props of the paint and bead board views. */
export interface BoardViewProps<P extends Puzzle = Puzzle> {
  puzzle: P;
  filled: Uint8Array;
  mode: ViewMode;
  highlightColor: number | null;
  original: HTMLCanvasElement | null;
  realistic?: RealisticView;
  /** `continuing` marks areas after the first of one drag. */
  onRegionTap(region: number, continuing?: boolean): void;
  /** Incrementing this asks the view to locate an unpainted area of highlightColor, or a mistake on realistic boards. */
  hintRequest?: number;
  onHintResult?(found: boolean): void;
  /** Incrementing this zooms out to show the whole picture. */
  fitRequest?: number;
  handleRef?: Ref<BoardHandle>;
  /** Paint boards: always outlines the paintable area of highlightColor nearest the middle of the view. */
  kidMode?: boolean;
  /** Bead boards: drags that start on a matching spot place beads along the path. */
  fastPlacement?: boolean;
}

type BoardState = Pick<BoardViewProps, 'puzzle' | 'filled' | 'mode' | 'highlightColor' | 'realistic'>;

/** Whether the brush, or the eraser, would change this region. */
export function canPaint({ puzzle, filled, mode, highlightColor, realistic }: BoardState, region: number): boolean {
  if (mode !== 'puzzle' || highlightColor === null) return false;
  if (!realistic) return !filled[region] && puzzle.regionColor[region] === highlightColor;
  if (realistic.submitted) return false;
  return realistic.painted[region] !== (realistic.erasing ? BLANK : highlightColor + 1);
}

/** Whether a hint may point at this region. */
export function isHintTarget(state: BoardState, region: number): boolean {
  const { puzzle, filled, highlightColor, realistic } = state;
  if (realistic) return isMistake(puzzle, realistic.painted, region);
  return !filled[region] && puzzle.regionColor[region] === highlightColor;
}

/** Realistic boards show the player's own colors and no highlight for the selected one. */
export function boardDisplayState({ filled, mode, highlightColor, realistic }: BoardState): DisplayState {
  if (!realistic) return { filled, mode, highlightColor };
  return { filled, mode, highlightColor: null, painted: realistic.painted, keepGuides: !realistic.submitted };
}
