import { REALISTIC } from '../engine/realistic';
import type { TuningSettings } from '../engine/config';
import type { Puzzle } from '../engine/pipeline';
import { coinsForPuzzle } from '../studio/catalog';
import { CoinIcon } from './CoinIcon';

const MODES: { realistic: boolean; label: string }[] = [
  { realistic: false, label: 'Classic' },
  { realistic: true, label: 'Realistic' },
];
const MODE_NOTES = {
  classic: 'Each color only goes where its number is.',
  realistic: `Any color goes anywhere, and nothing tells you when it is wrong. Pays ${REALISTIC.payoutMultiplier} times as much.`,
};

interface ModePickerProps {
  settings: TuningSettings;
  puzzle: Puzzle | null;
  onChange(settings: TuningSettings): void;
}

/** Classic or realistic painting, with what the picture pays either way. */
export function ModePicker({ settings, puzzle, onChange }: ModePickerProps) {
  const realistic = settings.realistic ?? false;
  return (
    <div className="panel-section">
      <h2>Mode</h2>
      <div className="segmented" role="radiogroup" aria-label="Mode">
        {MODES.map((mode) => (
          <button
            key={mode.label}
            type="button"
            role="radio"
            aria-checked={realistic === mode.realistic}
            className={realistic === mode.realistic ? 'is-active' : ''}
            // Classic is stored as a missing option, so it matches paintings made before modes existed.
            onClick={() => onChange({ ...settings, realistic: mode.realistic || undefined })}
          >
            {mode.label}
          </button>
        ))}
      </div>
      <p className="estimate">{realistic ? MODE_NOTES.realistic : MODE_NOTES.classic}</p>
      {puzzle && (
        <p className="estimate payout-line">
          <CoinIcon /> Pays {coinsForPuzzle({ kind: puzzle.kind, regionCount: puzzle.regionCount, realistic })} coins
        </p>
      )}
    </div>
  );
}
