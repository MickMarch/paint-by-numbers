import { BeadView } from './BeadView';
import type { BoardViewProps } from './boardViewProps';
import { PuzzleView } from './PuzzleView';

/** Picks the paint or bead board for the puzzle's kind. */
export function BoardView({ puzzle, handleRef, fastPlacement, ...rest }: BoardViewProps) {
  return puzzle.kind === 'beads' ? (
    <BeadView puzzle={puzzle} handleRef={handleRef} fastPlacement={fastPlacement} {...rest} />
  ) : (
    <PuzzleView puzzle={puzzle} {...rest} />
  );
}
