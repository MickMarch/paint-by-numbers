import { useMemo, useState } from 'react';
import type { Puzzle } from '../engine/pipeline';
import { Palette } from './Palette';
import { PuzzleView } from './PuzzleView';

const PERCENT = 100;
const LEAVE_WARNING = 'Leave this painting? Progress is not saved yet.';

interface PlayScreenProps {
  puzzle: Puzzle;
  onExit(): void;
}

export function PlayScreen({ puzzle, onExit }: PlayScreenProps) {
  const [filled, setFilled] = useState(() => new Uint8Array(puzzle.regionCount));
  const [selectedColor, setSelectedColor] = useState<number | null>(0);
  const [peeking, setPeeking] = useState(false);

  const filledArea = useMemo(() => {
    const totals = new Int32Array(puzzle.colorCount);
    for (let r = 0; r < puzzle.regionCount; r++) {
      if (filled[r]) totals[puzzle.regionColor[r]] += puzzle.regionArea[r];
    }
    return totals;
  }, [puzzle, filled]);

  const totalArea = puzzle.width * puzzle.height;
  const overall = Math.floor((filledArea.reduce((sum, area) => sum + area, 0) / totalArea) * PERCENT);

  const handleRegionTap = (region: number) => {
    if (filled[region] || puzzle.regionColor[region] !== selectedColor) return;
    const next = filled.slice();
    next[region] = 1;
    setFilled(next);
  };

  const handleExit = () => {
    if (overall === 0 || window.confirm(LEAVE_WARNING)) onExit();
  };

  return (
    <div className="play">
      <header className="toolbar">
        <button type="button" className="button" onClick={handleExit}>
          Back
        </button>
        <span className="progress-label">{overall}% painted</span>
        <button
          type="button"
          className="button"
          onPointerDown={() => setPeeking(true)}
          onPointerUp={() => setPeeking(false)}
          onPointerLeave={() => setPeeking(false)}
          onPointerCancel={() => setPeeking(false)}
          onContextMenu={(event) => event.preventDefault()}
        >
          Hold to peek
        </button>
      </header>
      <main className="stage">
        <PuzzleView
          puzzle={puzzle}
          filled={filled}
          mode={peeking ? 'preview' : 'puzzle'}
          highlightColor={selectedColor}
          original={null}
          onRegionTap={handleRegionTap}
        />
      </main>
      <footer className="palette-dock">
        <Palette puzzle={puzzle} filledArea={filledArea} selected={selectedColor} onSelect={setSelectedColor} />
      </footer>
    </div>
  );
}
