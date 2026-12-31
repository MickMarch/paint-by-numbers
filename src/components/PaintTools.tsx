interface PaintToolsProps {
  canUndo: boolean;
  canRedo: boolean;
  erasing: boolean;
  onUndo(): void;
  onRedo(): void;
  onToggleEraser(): void;
}

/** Undo, eraser and redo, stacked on the right edge of a realistic painting. */
export function PaintTools({ canUndo, canRedo, erasing, onUndo, onRedo, onToggleEraser }: PaintToolsProps) {
  return (
    <div className="paint-tools" role="toolbar" aria-label="Painting tools" aria-orientation="vertical">
      <button type="button" className="paint-tool" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={onUndo}>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="tray-icon">
          <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />
        </svg>
      </button>
      <button
        type="button"
        className="paint-tool"
        aria-label="Eraser"
        title="Eraser: tap an area to take its paint off"
        aria-pressed={erasing}
        onClick={onToggleEraser}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="tray-icon">
          <path d="M8 20l-5-5a1.5 1.5 0 0 1 0-2L13 3a1.5 1.5 0 0 1 2 0l6 6a1.5 1.5 0 0 1 0 2l-9 9zM8 8l8 8M8 20h13" />
        </svg>
      </button>
      <button type="button" className="paint-tool" aria-label="Redo" title="Redo" disabled={!canRedo} onClick={onRedo}>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="tray-icon">
          <path d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" />
        </svg>
      </button>
    </div>
  );
}
