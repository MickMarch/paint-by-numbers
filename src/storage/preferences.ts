import { PREFERENCE_PREFIX } from '../channel';

/** Small per-device conveniences. Every access tolerates storage being unavailable. */
const KEYS = {
  lastBackupAt: `${PREFERENCE_PREFIX}lastBackupAt`,
  installHintDismissedAt: `${PREFERENCE_PREFIX}installHintDismissedAt`,
  fastPlacement: `${PREFERENCE_PREFIX}fastPlacement`,
  kidMode: `${PREFERENCE_PREFIX}kidMode`,
  artGrid: `${PREFERENCE_PREFIX}artGrid`,
  theme: `${PREFERENCE_PREFIX}theme`,
  hideCompletedColors: `${PREFERENCE_PREFIX}hideCompletedColors`,
  swipe: `${PREFERENCE_PREFIX}swipe`,
} as const;

const ENABLED = 1;
const DISABLED = 0;

function readNumber(key: string): number | null {
  try {
    const raw = window.localStorage.getItem(key);
    const value = raw === null ? NaN : Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function readString(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeString(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Preferences are optional; the app works without them.
  }
}

function writeNumber(key: string, value: number): void {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Preferences are optional; the app works without them.
  }
}

export const preferences = {
  lastBackupAt: () => readNumber(KEYS.lastBackupAt),
  markBackedUp: () => writeNumber(KEYS.lastBackupAt, Date.now()),
  installHintDismissedAt: () => readNumber(KEYS.installHintDismissedAt),
  dismissInstallHint: () => writeNumber(KEYS.installHintDismissedAt, Date.now()),
  fastPlacement: () => readNumber(KEYS.fastPlacement) === ENABLED,
  setFastPlacement: (enabled: boolean) => writeNumber(KEYS.fastPlacement, enabled ? ENABLED : DISABLED),
  kidMode: () => readNumber(KEYS.kidMode) === ENABLED,
  setKidMode: (enabled: boolean) => writeNumber(KEYS.kidMode, enabled ? ENABLED : DISABLED),
  /** My art opens as a flat grid instead of the 3D room. */
  artGrid: () => readNumber(KEYS.artGrid) === ENABLED,
  setArtGrid: (enabled: boolean) => writeNumber(KEYS.artGrid, enabled ? ENABLED : DISABLED),
  hideCompletedColors: () => readNumber(KEYS.hideCompletedColors) === ENABLED,
  setHideCompletedColors: (enabled: boolean) => writeNumber(KEYS.hideCompletedColors, enabled ? ENABLED : DISABLED),
  /** Raw stored theme choice; see theme.ts for the allowed values. */
  theme: () => readString(KEYS.theme),
  setTheme: (theme: string) => writeString(KEYS.theme, theme),
  /** Raw stored swipe firmness; see viewport/swipe.ts for the allowed values. */
  swipe: () => readString(KEYS.swipe),
  setSwipe: (swipe: string) => writeString(KEYS.swipe, swipe),
};
