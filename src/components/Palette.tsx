import { useEffect, useRef, type CSSProperties, type PointerEvent } from 'react';
import { DEFAULT_MATERIAL } from '../engine/materials';
import type { Puzzle } from '../engine/pipeline';
import { contrastingText, paletteHex } from '../render/colorUtils';

const PERCENT = 100;

interface PaletteProps {
  puzzle: Puzzle;
  filledArea: Int32Array;
  selected: number | null;
  onSelect(color: number): void;
  /** Bead swatches can be dragged up onto the board; this receives the press. */
  onPiecePointerDown?(color: number, event: PointerEvent<HTMLButtonElement>): void;
}

/** Colors with progress rings. Bead puzzles show each color as a bead. */
export function Palette({ puzzle, filledArea, selected, onSelect, onPiecePointerDown }: PaletteProps) {
  const swatchRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const isBeads = puzzle.kind === 'beads';
  const pieceClass = isBeads ? ` piece piece-${puzzle.material ?? DEFAULT_MATERIAL}` : '';

  // Keep the active color in view, including when finishing a color selects the next one.
  useEffect(() => {
    if (selected === null) return;
    swatchRefs.current[selected]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [selected]);

  return (
    <div className={`palette${isBeads ? ' is-beads' : ''}`} role="listbox" aria-label="Colors">
      {Array.from({ length: puzzle.colorCount }, (_, color) => {
        const progress = puzzle.colorArea[color] ? filledArea[color] / puzzle.colorArea[color] : 0;
        const percent = Math.floor(progress * PERCENT);
        const complete = progress >= 1;
        const style = {
          '--swatch': paletteHex(puzzle.palette, color),
          '--swatch-text': contrastingText(puzzle.palette, color),
          '--progress': `${progress * PERCENT}%`,
        } as CSSProperties;
        return (
          <button
            key={color}
            ref={(element) => {
              swatchRefs.current[color] = element;
            }}
            type="button"
            role="option"
            aria-selected={selected === color}
            className={`swatch${selected === color ? ' is-selected' : ''}${complete ? ' is-complete' : ''}`}
            style={style}
            onClick={() => onSelect(color)}
            onPointerDown={complete || !onPiecePointerDown ? undefined : (event) => onPiecePointerDown(color, event)}
          >
            <span className="swatch-ring">
              <span className={`swatch-dot${pieceClass}`}>
                {complete ? (
                  <svg className="swatch-check" viewBox="0 0 24 24" aria-label="Complete">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : (
                  <span className="swatch-label">{color + 1}</span>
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
