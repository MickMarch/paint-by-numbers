import type { PuzzleOptions } from './config';
import type { Puzzle } from './pipeline';

export interface BuildRequest {
  id: number;
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  options: PuzzleOptions;
}

export type BuildResponse =
  | { id: number; ok: true; puzzle: Puzzle; elapsedMs: number }
  | { id: number; ok: false; error: string };
