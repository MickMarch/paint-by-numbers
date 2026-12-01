import { useEffect, useMemo, useRef, useState } from 'react';
import { useAutosave } from '../hooks/useAutosave';
import { paletteHex } from '../render/colorUtils';
import type { LoadedProject, ProjectProgress } from '../storage/projects';
import { Confetti, CONFETTI_LIFETIME_MS } from './Confetti';
import { FinishOverlay } from './FinishOverlay';
import { BoardView } from './BoardView';
import { Palette } from './Palette';

const PERCENT = 100;
const NOTICE_MS = 2200;
const NO_HINT_NOTICE = 'Every area of this color is painted.';
const COLOR_DONE_CONFETTI = 36;

interface ColorBurst {
  id: number;
  color: string;
}

interface PlayScreenProps {
  project: LoadedProject;
  onExit(): void;
}

function countUnfilled(filled: Uint8Array): number {
  let remaining = 0;
  for (let r = 0; r < filled.length; r++) if (!filled[r]) remaining++;
  return remaining;
}

export function PlayScreen({ project, onExit }: PlayScreenProps) {
  const { puzzle } = project.data;
  const [progress, setProgressState] = useState<ProjectProgress>(project.progress);
  // Drag strokes place several beads between renders, so edits build on the latest value, not the render's.
  const progressRef = useRef(project.progress);
  const setProgress = (next: ProjectProgress) => {
    progressRef.current = next;
    setProgressState(next);
  };
  const [peeking, setPeeking] = useState(false);
  const [hintRequest, setHintRequest] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [showFinish, setShowFinish] = useState(false);
  const [fitRequest, setFitRequest] = useState(0);
  const [burst, setBurst] = useState<ColorBurst | null>(null);
  const noticeTimerRef = useRef(0);
  const burstTimerRef = useRef(0);
  const { filled, selectedColor } = progress;

  const filledArea = useMemo(() => {
    const totals = new Int32Array(puzzle.colorCount);
    for (let r = 0; r < puzzle.regionCount; r++) {
      if (filled[r]) totals[puzzle.regionColor[r]] += puzzle.regionArea[r];
    }
    return totals;
  }, [puzzle, filled]);

  const remaining = useMemo(() => countUnfilled(filled), [filled]);
  const isComplete = remaining === 0;
  const totalArea = puzzle.width * puzzle.height;
  const paintedArea = filledArea.reduce((sum, area) => sum + area, 0);
  const percent = isComplete ? PERCENT : Math.floor((paintedArea / totalArea) * PERCENT);

  useAutosave(project.meta, puzzle, progress, percent);
  useEffect(
    () => () => {
      window.clearTimeout(noticeTimerRef.current);
      window.clearTimeout(burstTimerRef.current);
    },
    [],
  );

  const showNotice = (message: string) => {
    setNotice(message);
    window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), NOTICE_MS);
  };

  const celebrateColor = (color: number) => {
    setBurst((previous) => ({ id: (previous?.id ?? 0) + 1, color: paletteHex(puzzle.palette, color) }));
    window.clearTimeout(burstTimerRef.current);
    burstTimerRef.current = window.setTimeout(() => setBurst(null), CONFETTI_LIFETIME_MS);
  };

  /** Next color after `from` that still has unpainted areas, wrapping around. */
  const nextIncompleteColor = (nextFilled: Uint8Array, from: number): number | null => {
    const remainingByColor = new Int32Array(puzzle.colorCount);
    for (let r = 0; r < puzzle.regionCount; r++) if (!nextFilled[r]) remainingByColor[puzzle.regionColor[r]]++;
    for (let step = 1; step <= puzzle.colorCount; step++) {
      const candidate = (from + step) % puzzle.colorCount;
      if (remainingByColor[candidate] > 0) return candidate;
    }
    return null;
  };

  const handleRegionTap = (region: number) => {
    const progress = progressRef.current;
    const { filled, selectedColor } = progress;
    if (filled[region] || selectedColor === null || puzzle.regionColor[region] !== selectedColor) return;
    const nextFilled = filled.slice();
    nextFilled[region] = 1;
    const nextOrder = new Int32Array(progress.fillOrder.length + 1);
    nextOrder.set(progress.fillOrder);
    nextOrder[progress.fillOrder.length] = region;

    let nextSelected: number | null = selectedColor;
    const colorDone = !puzzle.regionColor.some((color, r) => color === selectedColor && !nextFilled[r]);
    if (colorDone) nextSelected = nextIncompleteColor(nextFilled, selectedColor);

    setProgress({ ...progress, filled: nextFilled, fillOrder: nextOrder, selectedColor: nextSelected });
    if (countUnfilled(nextFilled) === 0) {
      setShowFinish(true);
      setFitRequest((count) => count + 1);
    } else if (colorDone) {
      celebrateColor(selectedColor);
    }
  };

  const handleSelect = (color: number) => setProgress({ ...progressRef.current, selectedColor: color });
  const handleHintResult = (found: boolean) => {
    if (!found) showNotice(NO_HINT_NOTICE);
  };

  return (
    <div className="play">
      <header className="toolbar">
        <button type="button" className="button" onClick={onExit}>
          Gallery
        </button>
        <span className="progress-label">
          {project.meta.name} | {percent}%
        </span>
        <div className="toolbar-actions">
          {!isComplete && (
            <button
              type="button"
              className="button"
              disabled={selectedColor === null}
              onClick={() => setHintRequest((count) => count + 1)}
            >
              Hint
            </button>
          )}
          <button
            type="button"
            className="button hold-button"
            onPointerDown={() => setPeeking(true)}
            onPointerUp={() => setPeeking(false)}
            onPointerLeave={() => setPeeking(false)}
            onPointerCancel={() => setPeeking(false)}
            onContextMenu={(event) => event.preventDefault()}
          >
            Hold to peek
          </button>
        </div>
      </header>
      <main className="stage">
        <BoardView
          puzzle={puzzle}
          filled={filled}
          mode={peeking ? 'preview' : 'puzzle'}
          highlightColor={selectedColor}
          original={null}
          onRegionTap={handleRegionTap}
          hintRequest={hintRequest}
          onHintResult={handleHintResult}
          fitRequest={fitRequest}
        />
        {burst && <Confetti key={burst.id} colors={[burst.color]} count={COLOR_DONE_CONFETTI} />}
        {notice && <div className="busy">{notice}</div>}
        {showFinish && (
          <FinishOverlay
            puzzle={puzzle}
            name={project.meta.name}
            onAdmire={() => setShowFinish(false)}
            onGallery={onExit}
          />
        )}
      </main>
      {!isComplete && (
        <footer className="palette-dock">
          <Palette puzzle={puzzle} filledArea={filledArea} selected={selectedColor} onSelect={handleSelect} />
        </footer>
      )}
    </div>
  );
}
