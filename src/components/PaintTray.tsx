import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { materialInfo } from '../engine/materials';
import type { Puzzle } from '../engine/pipeline';
import { contrastingText, paletteHex } from '../render/colorUtils';
import { preferences } from '../storage/preferences';

const PERCENT = 100;
const CLOSE_KEY = 'Escape';

interface PaintTrayProps {
  puzzle: Puzzle;
  filledArea: Int32Array;
  selected: number | null;
  onSelect(color: number): void;
  /** Realistic paintings: the tray shows only colors, with this note in place of any progress. */
  plainStatus?: string;
  /** The loaded piece can be dragged up onto a pixel art board; this receives the press. */
  onPiecePointerDown?(color: number, event: PointerEvent): void;
}

interface PotProps {
  puzzle: Puzzle;
  color: number;
  /** Painted share of the color, 0 to 1, or null to show no progress at all. */
  progress: number | null;
}

/** One color with its progress ring: a pot of paint, or a piece for pixel art. */
function Pot({ puzzle, color, progress }: PotProps) {
  const pieceClass = puzzle.kind === 'beads' ? `piece piece-${materialInfo(puzzle.material).id}` : 'paint-pot';
  const style = {
    '--swatch': paletteHex(puzzle.palette, color),
    '--swatch-text': contrastingText(puzzle.palette, color),
    '--progress': `${(progress ?? 0) * PERCENT}%`,
  } as CSSProperties;
  return (
    <span className={`swatch-ring${progress === null ? ' is-plain' : ''}`} style={style}>
      <span className={`swatch-dot ${pieceClass}`}>
        {progress !== null && progress >= 1 ? (
          <svg className="swatch-check" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        ) : (
          <span className="swatch-label">{color + 1}</span>
        )}
      </span>
    </span>
  );
}

function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="tray-icon">
      {open ? (
        <>
          <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
        </>
      ) : (
        <path d="M2 10s3.6 5.5 10 5.5S22 10 22 10M12 15.5v3.5M6.5 14l-2 3M17.5 14l2 3" />
      )}
    </svg>
  );
}

/** The loaded color sits in the middle of the bar; tapping the bar opens the tray with every color. */
export function PaintTray({ puzzle, filledArea, selected, onSelect, plainStatus, onPiecePointerDown }: PaintTrayProps) {
  const isPlain = plainStatus !== undefined;
  const [open, setOpen] = useState(false);
  const [hideCompleted, setHideCompleted] = useState(preferences.hideCompletedColors);
  const barRef = useRef<HTMLButtonElement>(null);
  const trayId = useId();
  const isBeads = puzzle.kind === 'beads';

  const colors = Array.from({ length: puzzle.colorCount }, (_, color) => ({
    color,
    progress: puzzle.colorArea[color] ? filledArea[color] / puzzle.colorArea[color] : 0,
  }));
  const completedCount = colors.filter(({ progress }) => progress >= 1).length;
  const visible = hideCompleted && !isPlain ? colors.filter(({ progress }) => progress < 1) : colors;
  const loaded = selected === null ? null : colors[selected];

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => event.key === CLOSE_KEY && setOpen(false);
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open]);

  const pick = (color: number) => {
    onSelect(color);
    setOpen(false);
    barRef.current?.focus({ preventScroll: true });
  };
  const toggleCompleted = () => {
    preferences.setHideCompletedColors(!hideCompleted);
    setHideCompleted(!hideCompleted);
  };

  return (
    <footer className={`palette-dock${isBeads ? ' is-beads' : ''}${open ? ' is-open' : ''}`}>
      {open && <div className="tray-backdrop" onClick={() => setOpen(false)} />}
      <div id={trayId} className="paint-tray" inert={!open}>
        {!isPlain && (
          <div className="tray-header">
            <span>
              {completedCount} of {puzzle.colorCount} colors done
            </span>
            <button type="button" className="tray-toggle" onClick={toggleCompleted}>
              <EyeIcon open={!hideCompleted} />
              {hideCompleted ? 'Show completed colors' : 'Hide completed colors'}
            </button>
          </div>
        )}
        <div className="tray-wells" role="listbox" aria-label="Colors">
          {visible.map(({ color, progress }) => {
            const percent = Math.floor(progress * PERCENT);
            return (
              <button
                key={color}
                type="button"
                role="option"
                aria-selected={selected === color}
                aria-label={isPlain ? `Color ${color + 1}` : `Color ${color + 1}, ${percent}% done`}
                className={`swatch${selected === color ? ' is-selected' : ''}${!isPlain && progress >= 1 ? ' is-complete' : ''}`}
                onClick={() => pick(color)}
              >
                <Pot puzzle={puzzle} color={color} progress={isPlain ? null : progress} />
                {!isPlain && <span className="swatch-percent">{percent}%</span>}
              </button>
            );
          })}
        </div>
      </div>
      <button
        ref={barRef}
        type="button"
        className="tray-bar"
        aria-expanded={open}
        aria-controls={trayId}
        aria-label={open ? 'Close the colors' : `${loaded ? `Color ${loaded.color + 1} loaded. ` : ''}Show all colors`}
        onClick={() => setOpen(!open)}
      >
        <span className="tray-status">
          {plainStatus ?? (loaded && `${Math.floor(loaded.progress * PERCENT)}% done`)}
        </span>
        <span
          className="tray-loaded"
          onPointerDown={loaded && onPiecePointerDown ? (event) => onPiecePointerDown(loaded.color, event) : undefined}
        >
          {loaded && <Pot puzzle={puzzle} color={loaded.color} progress={isPlain ? null : loaded.progress} />}
        </span>
        <span className="tray-expand">
          {open ? 'Close' : 'All colors'}
          <svg viewBox="0 0 24 24" aria-hidden="true" className="tray-icon tray-chevron">
            <path d="M6 15l6-6 6 6" />
          </svg>
        </span>
      </button>
    </footer>
  );
}
