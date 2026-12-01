import type { Puzzle } from '../engine/pipeline';
import type { ViewMode } from '../render/raster';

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
}
