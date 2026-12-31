import { preferences } from '../storage/preferences';

/** How far a finger has to slide before the picture moves instead of the press counting as a tap. */
export type SwipeChoice = 'light' | 'normal' | 'firm';

export const SWIPE_CHOICES: readonly { id: SwipeChoice; label: string; slopPx: number }[] = [
  { id: 'light', label: 'Light', slopPx: 10 },
  { id: 'normal', label: 'Normal', slopPx: 24 },
  { id: 'firm', label: 'Firm', slopPx: 48 },
];

const DEFAULT_SWIPE: SwipeChoice = 'normal';
const KID_SWIPE: SwipeChoice = 'firm';

export function savedSwipe(): SwipeChoice {
  const stored = preferences.swipe();
  return SWIPE_CHOICES.find((choice) => choice.id === stored)?.id ?? DEFAULT_SWIPE;
}

/** Kid mode always takes the firmest setting, since small fingers slide while tapping. */
export function touchSlopPx(kidMode: boolean): number {
  const id = kidMode ? KID_SWIPE : savedSwipe();
  return SWIPE_CHOICES.find((choice) => choice.id === id)!.slopPx;
}
