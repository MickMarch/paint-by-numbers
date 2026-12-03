export const COUNTDOWN_FROM = 10;
const COUNTDOWN_TO = 1;

/** Progress through a picked-color countdown: the number expected next, and the last one picked. */
export interface CountdownState {
  expected: number;
  last: number | null;
}

export const COUNTDOWN_START: CountdownState = { expected: COUNTDOWN_FROM, last: null };

/**
 * Advances when colors are picked counting down from COUNTDOWN_FROM to 1. Picking the
 * same number again is ignored; any other number starts over, counting a fresh
 * COUNTDOWN_FROM as the first step.
 */
export function advanceCountdown(state: CountdownState, picked: number): { state: CountdownState; done: boolean } {
  if (picked === state.last) return { state, done: false };
  if (picked === state.expected) {
    if (picked === COUNTDOWN_TO) return { state: COUNTDOWN_START, done: true };
    return { state: { expected: picked - 1, last: picked }, done: false };
  }
  const restarted = picked === COUNTDOWN_FROM;
  return {
    state: restarted ? { expected: COUNTDOWN_FROM - 1, last: picked } : { ...COUNTDOWN_START, last: picked },
    done: false,
  };
}
