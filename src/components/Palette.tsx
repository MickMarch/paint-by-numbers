import type { CSSProperties } from 'react';
import type { Puzzle } from '../engine/pipeline';
import { contrastingText, paletteHex } from '../render/colorUtils';

const PERCENT = 100;

interface PaletteProps {
  puzzle: Puzzle;
  filledArea: Int32Array;
  selected: number | null;
  onSelect(color: number): void;
}

export function Palette({ puzzle, filledArea, selected, onSelect }: PaletteProps) {
  return (
    <div className="palette" role="listbox" aria-label="Colors">
      {Array.from({ length: puzzle.colorCount }, (_, color) => {
        const progress = puzzle.colorArea[color] ? filledArea[color] / puzzle.colorArea[color] : 0;
        const percent = Math.floor(progress * PERCENT);
        const style = {
          '--swatch': paletteHex(puzzle.palette, color),
          '--swatch-text': contrastingText(puzzle.palette, color),
          '--progress': `${progress * PERCENT}%`,
        } as CSSProperties;
        return (
          <button
            key={color}
            type="button"
            role="option"
            aria-selected={selected === color}
            className={`swatch${selected === color ? ' is-selected' : ''}${progress >= 1 ? ' is-complete' : ''}`}
            style={style}
            onClick={() => onSelect(color)}
          >
            <span className="swatch-ring">
              <span className="swatch-dot">
                {progress >= 1 ? (
                  <svg className="swatch-check" viewBox="0 0 24 24" aria-label="Complete">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : (
                  color + 1
                )}
              </span>
            </span>
            <span className="swatch-percent">{percent}%</span>
          </button>
        );
      })}
    </div>
  );
}
