import { useMemo } from 'react';
import type { Puzzle } from '../engine/pipeline';
import { paletteHex } from '../render/colorUtils';
import { Confetti } from './Confetti';

const MIN_FINISH_CONFETTI = 48;
const FINISH_CONFETTI_PER_COLOR = 3;

interface FinishOverlayProps {
  puzzle: Puzzle;
  name: string;
  onAdmire(): void;
  onGallery(): void;
}

/** Celebration shown once when the last area is painted. Confetti uses every color in the painting. */
export function FinishOverlay({ puzzle, name, onAdmire, onGallery }: FinishOverlayProps) {
  const colors = useMemo(
    () => Array.from({ length: puzzle.colorCount }, (_, i) => paletteHex(puzzle.palette, i)),
    [puzzle],
  );
  const count = Math.max(MIN_FINISH_CONFETTI, colors.length * FINISH_CONFETTI_PER_COLOR);

  return (
    <div className="finish-overlay" role="dialog" aria-modal="true" aria-labelledby="finish-title">
      <Confetti colors={colors} count={count} variant={puzzle.kind === 'beads' ? 'pearls' : 'paper'} />
      <div className="finish-card">
        <h2 id="finish-title">Finished!</h2>
        <p>
          {puzzle.kind === 'beads' ? 'You placed every bead in' : 'You painted'} <strong>{name}</strong>:{' '}
          {puzzle.regionCount} {puzzle.kind === 'beads' ? 'beads' : 'areas'} in {puzzle.colorCount} colors.
        </p>
        <div className="finish-actions">
          <button type="button" className="button" onClick={onAdmire}>
            Admire it
          </button>
          <button type="button" className="button primary" onClick={onGallery}>
            Back to gallery
          </button>
        </div>
      </div>
    </div>
  );
}
