import { preferences } from './storage/preferences';

/** System follows the device's light or dark setting. */
export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEME_CHOICES: readonly { id: ThemeChoice; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

const DEFAULT_THEME: ThemeChoice = 'system';

export function savedTheme(): ThemeChoice {
  const stored = preferences.theme();
  return THEME_CHOICES.find((choice) => choice.id === stored)?.id ?? DEFAULT_THEME;
}

/** A picked theme is set on the root element; without one the stylesheet follows the device. */
export function applyTheme(theme: ThemeChoice): void {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
}

export function setTheme(theme: ThemeChoice): void {
  preferences.setTheme(theme);
  applyTheme(theme);
}
