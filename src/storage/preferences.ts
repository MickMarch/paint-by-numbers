import { PREFERENCE_PREFIX } from '../channel';

/** Small per-device conveniences. Every access tolerates storage being unavailable. */
const KEYS = {
  lastBackupAt: `${PREFERENCE_PREFIX}lastBackupAt`,
  installHintDismissedAt: `${PREFERENCE_PREFIX}installHintDismissedAt`,
} as const;

function readNumber(key: string): number | null {
  try {
    const raw = window.localStorage.getItem(key);
    const value = raw === null ? NaN : Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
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
};
