import { useMemo, useState } from 'react';
import { useAutosave } from '../hooks/useAutosave';
import type { LoadedProject, ProjectProgress } from '../storage/projects';
import { Palette } from './Palette';
import { PuzzleView } from './PuzzleView';

const PERCENT = 100;

interface PlayScreenProps {
  project: LoadedProject;
  onExit(): void;
}

export function PlayScreen({ project, onExit }: PlayScreenProps) {
  const { puzzle } = project.data;
  const [progress, setProgress] = useState<ProjectProgress>(project.progress);
  const [peeking, setPeeking] = useState(false);
  const { filled, selectedColor } = progress;

  const filledArea = useMemo(() => {
    const totals = new Int32Array(puzzle.colorCount);
    for (let r = 0; r < puzzle.regionCount; r++) {
      if (filled[r]) totals[puzzle.regionColor[r]] += puzzle.regionArea[r];
    }
    return totals;
  }, [puzzle, filled]);

  const totalArea = puzzle.width * puzzle.height;
  const paintedArea = filledArea.reduce((sum, area) => sum + area, 0);
  const percent = Math.floor((paintedArea / totalArea) * PERCENT);

  useAutosave(project.meta, puzzle, progress, percent);

  const handleRegionTap = (region: number) => {
    if (filled[region] || puzzle.regionColor[region] !== selectedColor) return;
    const nextFilled = filled.slice();
    nextFilled[region] = 1;
    const nextOrder = new Int32Array(progress.fillOrder.length + 1);
    nextOrder.set(progress.fillOrder);
    nextOrder[progress.fillOrder.length] = region;
    setProgress({ ...progress, filled: nextFilled, fillOrder: nextOrder });
  };

  const handleSelect = (color: number) => setProgress({ ...progress, selectedColor: color });

  return (
    <div className="play">
      <header className="toolbar">
        <button type="button" className="button" onClick={onExit}>
          Gallery
        </button>
        <span className="progress-label">
          {project.meta.name} | {percent}%
        </span>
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
        <Palette puzzle={puzzle} filledArea={filledArea} selected={selectedColor} onSelect={handleSelect} />
      </footer>
    </div>
  );
}
