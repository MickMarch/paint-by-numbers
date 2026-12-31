import { useState } from 'react';
import { THEME_CHOICES, savedTheme, setTheme, type ThemeChoice } from '../theme';
import { preferences } from '../storage/preferences';
import { SWIPE_CHOICES, savedSwipe, type SwipeChoice } from '../viewport/swipe';
import { Dialog } from './Dialog';

/** Device settings. Kept on this device only, like the paintings. */
export function SettingsDialog({ onClose }: { onClose(): void }) {
  const [theme, setThemeState] = useState<ThemeChoice>(savedTheme);
  const pickTheme = (choice: ThemeChoice) => {
    setTheme(choice);
    setThemeState(choice);
  };
  const [swipe, setSwipe] = useState<SwipeChoice>(savedSwipe);
  const pickSwipe = (choice: SwipeChoice) => {
    preferences.setSwipe(choice);
    setSwipe(choice);
  };
  return (
    <Dialog title="Settings" onClose={onClose} closeLabel="Done">
      <div className="settings-row">
        <span id="theme-label">Theme</span>
        <div className="segmented" role="radiogroup" aria-labelledby="theme-label">
          {THEME_CHOICES.map((choice) => (
            <button
              key={choice.id}
              type="button"
              role="radio"
              aria-checked={theme === choice.id}
              className={theme === choice.id ? 'is-active' : ''}
              onClick={() => pickTheme(choice.id)}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </div>
      <p className="dialog-note">System matches your device's light or dark mode.</p>
      <div className="settings-row">
        <span id="swipe-label">Swipe to move</span>
        <div className="segmented" role="radiogroup" aria-labelledby="swipe-label">
          {SWIPE_CHOICES.map((choice) => (
            <button
              key={choice.id}
              type="button"
              role="radio"
              aria-checked={swipe === choice.id}
              className={swipe === choice.id ? 'is-active' : ''}
              onClick={() => pickSwipe(choice.id)}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </div>
      <p className="dialog-note">
        Firm needs a longer slide before the picture moves, so wobbly taps still paint. Kid mode always uses Firm.
      </p>
    </Dialog>
  );
}

/** Gear button that opens Settings. */
export function SettingsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="button icon-button" aria-label="Settings" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="zoom-icon">
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
        </svg>
      </button>
      {open && <SettingsDialog onClose={() => setOpen(false)} />}
    </>
  );
}
