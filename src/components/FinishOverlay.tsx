import { useMemo, type CSSProperties } from 'react';
import type { Puzzle } from '../engine/pipeline';
import { paletteHex } from '../render/colorUtils';

const CONFETTI_COUNT = 48;
const CONFETTI_MAX_DELAY_S = 1.2;
const CONFETTI_MIN_DURATION_S = 2.2;
const CONFETTI_DURATION_SPREAD_S = 1.6;
const CONFETTI_MAX_DRIFT_PX = 120;
const PERCENT = 100;

interface FinishOverlayProps {
  puzzle: Puzzle;
  name: string;
  onAdmire(): void;
  onGallery(): void;
}

/** Celebration shown once when the last area is painted. Confetti uses the painting's own palette. */
export function FinishOverlay({ puzzle, name, onAdmire, onGallery }: FinishOverlayProps) {
  const pieces = useMemo(
    () =>
      Array.from({ length: CONFETTI_COUNT }, (_, i) => ({
        color: paletteHex(puzzle.palette, i % puzzle.colorCount),
        left: Math.random() * PERCENT,
        delay: Math.random() * CONFETTI_MAX_DELAY_S,
        duration: CONFETTI_MIN_DURATION_S + Math.random() * CONFETTI_DURATION_SPREAD_S,
        drift: (Math.random() * 2 - 1) * CONFETTI_MAX_DRIFT_PX,
      })),
    [puzzle],
  );

  return (
    <div className="finish-overlay" role="dialog" aria-modal="true" aria-labelledby="finish-title">
      <div className="confetti" aria-hidden="true">
        {pieces.map((piece, i) => (
          <span
            key={i}
            style={
              {
                left: `${piece.left}%`,
                background: piece.color,
                animationDelay: `${piece.delay}s`,
                animationDuration: `${piece.duration}s`,
                '--drift': `${piece.drift}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="finish-card">
        <h2 id="finish-title">Finished!</h2>
        <p>
          You painted <strong>{name}</strong>: {puzzle.regionCount} areas in {puzzle.colorCount} colors.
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
