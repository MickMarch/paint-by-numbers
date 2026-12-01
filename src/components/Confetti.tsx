import { useMemo, type CSSProperties } from 'react';

const CONFETTI_MAX_DELAY_S = 1.2;
const CONFETTI_MIN_DURATION_S = 2.2;
const CONFETTI_DURATION_SPREAD_S = 1.6;
const CONFETTI_MAX_DRIFT_PX = 120;
const PERCENT = 100;
const MS_PER_SECOND = 1000;

/** Time until the last piece has left the screen. */
export const CONFETTI_LIFETIME_MS =
  (CONFETTI_MAX_DELAY_S + CONFETTI_MIN_DURATION_S + CONFETTI_DURATION_SPREAD_S) * MS_PER_SECOND;

interface ConfettiProps {
  colors: readonly string[];
  count: number;
}

/** Falling confetti that cycles through the given colors. Hidden when reduced motion is requested. */
export function Confetti({ colors, count }: ConfettiProps) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        color: colors[i % colors.length],
        left: Math.random() * PERCENT,
        delay: Math.random() * CONFETTI_MAX_DELAY_S,
        duration: CONFETTI_MIN_DURATION_S + Math.random() * CONFETTI_DURATION_SPREAD_S,
        drift: (Math.random() * 2 - 1) * CONFETTI_MAX_DRIFT_PX,
      })),
    [colors, count],
  );

  return (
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
  );
}
