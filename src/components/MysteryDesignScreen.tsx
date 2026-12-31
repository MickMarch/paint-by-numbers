import { useMemo } from 'react';
import type { PuzzleEngine } from '../engine/client';
import type { TuningSettings } from '../engine/config';
import { creditLine, type PhotoCredit } from '../engine/dailyPhoto';
import type { SourceImage } from '../engine/image';
import type { Puzzle } from '../engine/pipeline';
import { usePuzzleBuild } from '../hooks/usePuzzleBuild';
import { BoardView } from './BoardView';
import { DifficultyPicker } from './DifficultyPicker';
import { ModePicker } from './ModePicker';

const NO_OP = () => {};

interface MysteryDesignScreenProps {
  engine: PuzzleEngine | null;
  source: SourceImage;
  name: string;
  settings: TuningSettings;
  onSettingsChange(settings: TuningSettings): void;
  onCancel(): void;
  onStart(puzzle: Puzzle): void;
  credit?: PhotoCredit;
}

/** Setup for a photo of the day: only the outlines and a difficulty, so the picture stays a surprise. */
export function MysteryDesignScreen(props: MysteryDesignScreenProps) {
  // The mode does not change the puzzle, so switching it never rebuilds the outlines.
  const { realistic: _realistic, ...buildFields } = props.settings;
  const buildKey = JSON.stringify(buildFields);
  const buildSettings = useMemo(() => buildFields, [buildKey]);
  const { result, busy, error } = usePuzzleBuild(props.engine, props.source, buildSettings);
  const puzzle = result?.puzzle ?? null;
  const unpainted = useMemo(() => new Uint8Array(puzzle?.regionCount ?? 0), [puzzle]);

  return (
    <div className="design">
      <header className="design-header">
        <div>
          <h1>{props.name}</h1>
          <p>A surprise picture. Pick a difficulty and see what it turns into as you paint.</p>
          {/* No link here: the photo's page would give the picture away. */}
          {props.credit && <p className="photo-credit">{creditLine(props.credit)}</p>}
        </div>
        <button type="button" className="button" onClick={props.onCancel}>
          Cancel
        </button>
      </header>

      <main className="stage design-stage">
        {puzzle && (
          <BoardView
            puzzle={puzzle}
            filled={unpainted}
            mode="puzzle"
            highlightColor={null}
            original={null}
            onRegionTap={NO_OP}
          />
        )}
        {busy && <div className="busy">Drawing the outlines...</div>}
        {error && <div className="error">{error}</div>}
      </main>

      <section className="design-panel">
        <div className="panel-section">
          <h2>Difficulty</h2>
          <DifficultyPicker settings={props.settings} onChange={props.onSettingsChange} />
          {puzzle && (
            <p className="estimate">
              {puzzle.colorCount} colors | {puzzle.regionCount} areas
            </p>
          )}
        </div>
        <ModePicker settings={props.settings} puzzle={puzzle} onChange={props.onSettingsChange} />
        <button
          type="button"
          className="button primary start-button"
          disabled={!puzzle || busy}
          onClick={() => puzzle && props.onStart(puzzle)}
        >
          Start painting
        </button>
      </section>
    </div>
  );
}
