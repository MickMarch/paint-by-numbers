import { DIFFICULTY_LEVELS, matchDifficulty, type TuningSettings } from '../engine/config';

interface DifficultyPickerProps {
  settings: TuningSettings;
  onChange(settings: TuningSettings): void;
}

export function DifficultyPicker({ settings, onChange }: DifficultyPickerProps) {
  const selectedId = matchDifficulty(settings);
  return (
    <div className="segmented difficulty" role="radiogroup" aria-label="Difficulty">
      {DIFFICULTY_LEVELS.map(({ id, label, colorCount, detailLevel }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={selectedId === id}
          className={selectedId === id ? 'is-active' : ''}
          onClick={() => onChange({ ...settings, colorCount, detailLevel })}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
