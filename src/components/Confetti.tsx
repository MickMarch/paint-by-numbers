import { useMemo, type CSSProperties } from 'react';
import type { GridMaterial } from '../engine/materials';

const CONFETTI_MAX_DELAY_S = 1.2;
const CONFETTI_MIN_DURATION_S = 2.2;
const CONFETTI_DURATION_SPREAD_S = 1.6;
const CONFETTI_MAX_DRIFT_PX = 120;
const PERCENT = 100;
const MS_PER_SECOND = 1000;
const PEARL_MIN_SIZE_PX = 10;
const PEARL_SIZE_SPREAD_PX = 18;

/** Paper confetti, or pieces of a grid material in varying sizes. */
export type ConfettiVariant = 'paper' | GridMaterial;

/** Time until the last piece has left the screen. */
export const CONFETTI_LIFETIME_MS =
  (CONFETTI_MAX_DELAY_S + CONFETTI_MIN_DURATION_S + CONFETTI_DURATION_SPREAD_S) * MS_PER_SECOND;

interface ConfettiProps {
  colors: readonly string[];
  count: number;
  variant?: ConfettiVariant;
}

interface Piece {
  color: string;
  left: number;
  delay: number;
  duration: number;
  drift: number;
  size: number;
}

function pieceStyle(piece: Piece, isPieces: boolean): CSSProperties {
  const look: Record<string, string | number> = isPieces
    ? { '--swatch': piece.color, width: piece.size, height: piece.size, fontSize: piece.size }
    : { background: piece.color };
  return {
    ...look,
    left: `${piece.left}%`,
    animationDelay: `${piece.delay}s`,
    animationDuration: `${piece.duration}s`,
    '--drift': `${piece.drift}px`,
  } as CSSProperties;
}

/** Falling confetti that cycles through the given colors. Hidden when reduced motion is requested. */
export function Confetti({ colors, count, variant = 'paper' }: ConfettiProps) {
  const isPieces = variant !== 'paper';
  const pieces = useMemo<Piece[]>(
    () =>
      Array.from({ length: count }, (_, i) => ({
        color: colors[i % colors.length],
        left: Math.random() * PERCENT,
        delay: Math.random() * CONFETTI_MAX_DELAY_S,
        duration: CONFETTI_MIN_DURATION_S + Math.random() * CONFETTI_DURATION_SPREAD_S,
        drift: (Math.random() * 2 - 1) * CONFETTI_MAX_DRIFT_PX,
        size: PEARL_MIN_SIZE_PX + Math.random() * PEARL_SIZE_SPREAD_PX,
      })),
    [colors, count],
  );

  return (
    <div className={`confetti${isPieces ? ' is-pieces' : ''}`} aria-hidden="true">
      {pieces.map((piece, i) => (
        <span key={i} className={isPieces ? `piece piece-${variant}` : undefined} style={pieceStyle(piece, isPieces)} />
      ))}
    </div>
  );
}
