import type { Ref } from 'react';
import type { Puzzle } from '../engine/pipeline';
import type { ViewMode } from '../render/raster';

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

/** Shared props of the paint and bead board views. */
export interface BoardViewProps<P extends Puzzle = Puzzle> {
  puzzle: P;
  filled: Uint8Array;
  mode: ViewMode;
  highlightColor: number | null;
  original: HTMLCanvasElement | null;
  onRegionTap(region: number): void;
  /** Incrementing this asks the view to locate an unpainted area of highlightColor. */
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
