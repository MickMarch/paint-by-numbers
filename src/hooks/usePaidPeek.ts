import { useEffect, useRef, useState } from 'react';

const TICK_MS = 1000;

export interface PaidPeek {
  /** Seconds left on a bought peek, or null when none is bought. */
  secondsLeft: number | null;
  buy(): void;
  /** Starts the countdown on the first press; it keeps running between presses. */
  start(): void;
}

/** A peek that runs out a fixed time after it is first used. */
export function usePaidPeek(seconds: number, onExpire: () => void): PaidPeek {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const timerRef = useRef(0);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;
  useEffect(() => () => window.clearInterval(timerRef.current), []);

  const start = () => {
    if (timerRef.current) return;
    let left = seconds;
    timerRef.current = window.setInterval(() => {
      left--;
      if (left > 0) {
        setSecondsLeft(left);
        return;
      }
      window.clearInterval(timerRef.current);
      timerRef.current = 0;
      setSecondsLeft(null);
      onExpireRef.current();
    }, TICK_MS);
  };
  return { secondsLeft, buy: () => setSecondsLeft(seconds), start };
}
