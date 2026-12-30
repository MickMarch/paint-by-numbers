import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { BoardColorId } from '../engine/boards';
import { materialInfo } from '../engine/materials';
import { isSecretPicture, type Puzzle } from '../engine/pipeline';
import { COUNTDOWN_START, advanceCountdown } from '../engine/countdown';
import { IS_DEV_CHANNEL } from '../channel';
import { useAutosave } from '../hooks/useAutosave';
import { useLongPress } from '../hooks/useLongPress';
import { usePieceDrag } from '../hooks/usePieceDrag';
import { paletteHex } from '../render/colorUtils';
import { playChime, playRocketEngine, unlockAudio } from '../render/sounds';
import { speak } from '../render/speech';
import { boardStyle } from '../render/pieces';
import { preferences } from '../storage/preferences';
import { changeBoardColor } from '../studio/artImage';
import type { LoadedProject, ProjectProgress } from '../storage/projects';
import type { BoardHandle } from './boardViewProps';
import { Confetti, CONFETTI_LIFETIME_MS } from './Confetti';
import { FinishOverlay } from './FinishOverlay';
import type { FinishReward } from '../storage/studio';
import { HintIcon } from './HintIcon';
import { KidIcon } from './KidIcon';
import { BoardColorDialog } from './BoardColorPicker';
import { BoardView } from './BoardView';
import { PaintTray } from './PaintTray';
import { RocketLaunch } from './RocketLaunch';
import { SaveImageDialog } from './SaveImageDialog';

const PERCENT = 100;
const NOTICE_MS = 2200;
const NO_HINT_NOTICE = 'Every area of this color is painted.';
const COLOR_DONE_CONFETTI = 96;
/** Gold flecks mixed into a finished color's confetti; the color itself appears twice as often. */
const CONFETTI_SPARKLE = '#ffd166';
/** Holding the hint button this long switches kid mode on or off. */
const KID_MODE_HOLD_MS = 3000;
const KID_MODE_ON_NOTICE = 'Kid mode on: numbers are read aloud and the next area is outlined.';
const KID_MODE_OFF_NOTICE = 'Kid mode off.';
const LIFT_OFF_SPEECH = 'Lift off!';

interface ColorBurst {
  id: number;
  colors: string[];
}

interface PlayScreenProps {
  project: LoadedProject;
  reward: FinishReward | null;
  onExit(): void;
  onHang(id: string): void;
}

function countUnfilled(filled: Uint8Array): number {
  let remaining = 0;
  for (let r = 0; r < filled.length; r++) if (!filled[r]) remaining++;
  return remaining;
}

/** Next color after `from` that still has unfilled regions, wrapping around. */
function nextIncompleteColor(puzzle: Puzzle, filled: Uint8Array, from: number): number | null {
  const remainingByColor = new Int32Array(puzzle.colorCount);
  for (let r = 0; r < puzzle.regionCount; r++) if (!filled[r]) remainingByColor[puzzle.regionColor[r]]++;
  for (let step = 1; step <= puzzle.colorCount; step++) {
    const candidate = (from + step) % puzzle.colorCount;
    if (remainingByColor[candidate] > 0) return candidate;
  }
  return null;
}

export function PlayScreen({ project, reward, onExit, onHang }: PlayScreenProps) {
  const savedPuzzle = project.data.puzzle;
  const [boardColor, setBoardColor] = useState(savedPuzzle.kind === 'beads' ? savedPuzzle.boardColor : undefined);
  const puzzle = useMemo<Puzzle>(
    () => (savedPuzzle.kind === 'beads' && boardColor ? { ...savedPuzzle, boardColor } : savedPuzzle),
    [savedPuzzle, boardColor],
  );
  const isBeads = puzzle.kind === 'beads';
  const material = materialInfo(puzzle.kind === 'beads' ? puzzle.material : undefined);
  // Reopening a project starts on the first color that still has work left.
  const [initialProgress] = useState<ProjectProgress>(() => ({
    ...project.progress,
    selectedColor: nextIncompleteColor(puzzle, project.progress.filled, puzzle.colorCount - 1),
  }));
  const [progress, setProgressState] = useState<ProjectProgress>(initialProgress);
  // Drag strokes place several beads between renders, so edits build on the latest value, not the render's.
  const progressRef = useRef(initialProgress);
  const setProgress = (next: ProjectProgress) => {
    progressRef.current = next;
    setProgressState(next);
  };
  const [peeking, setPeeking] = useState(false);
  const [hintRequest, setHintRequest] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [showFinish, setShowFinish] = useState(false);
  const [showSave, setShowSave] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const pickBoard = (color: BoardColorId) => {
    setBoardColor(color);
    void changeBoardColor(project.meta.id, color);
  };
  const [fitRequest, setFitRequest] = useState(0);
  const [burst, setBurst] = useState<ColorBurst | null>(null);
  const [fastPlacement, setFastPlacement] = useState(preferences.fastPlacement);
  const [kidMode, setKidMode] = useState(preferences.kidMode);
  const [launching, setLaunching] = useState(false);
  const countdownRef = useRef(COUNTDOWN_START);
  const boardRef = useRef<BoardHandle>(null);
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
  // Surprise colors and photos of the day stay secret until the last area is painted.
  const canPeek = !isSecretPicture(puzzle) || isComplete;
  const percent = isComplete ? PERCENT : Math.floor((paintedArea / totalArea) * PERCENT);

  // The name lives here so an autosave after renaming writes the new name, never the old one.
  const [name, setName] = useState(project.meta.name);
  const meta = useMemo(() => ({ ...project.meta, name }), [project.meta, name]);
  const { saveNow } = useAutosave(meta, puzzle, progress, percent);
  const rename = async (next: string) => {
    setName(next);
    await saveNow({ name: next });
  };
  // A painting left at 99% by an interrupted save heals itself when opened.
  useEffect(() => {
    if (isComplete && project.meta.percent < PERCENT) void saveNow();
  }, []);
  // Leaving right after the last stroke must not beat the save, or the list still shows it unfinished.
  const leave = (go: () => void) => () => void saveNow().then(go, go);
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
    const hex = paletteHex(puzzle.palette, color);
    setBurst((previous) => ({ id: (previous?.id ?? 0) + 1, colors: [hex, hex, CONFETTI_SPARKLE] }));
    if (kidMode) playChime();
    window.clearTimeout(burstTimerRef.current);
    burstTimerRef.current = window.setTimeout(() => setBurst(null), CONFETTI_LIFETIME_MS);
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
    if (colorDone) nextSelected = nextIncompleteColor(puzzle, nextFilled, selectedColor);

    setProgress({ ...progress, filled: nextFilled, fillOrder: nextOrder, selectedColor: nextSelected });
    if (countUnfilled(nextFilled) === 0) {
      setShowFinish(true);
      setFitRequest((count) => count + 1);
      if (kidMode) playChime();
    } else if (colorDone) {
      celebrateColor(selectedColor);
    }
  };

  /** Dev builds only: paints everything but one area, then points at it, so the finish can be tested quickly. */
  const devFillAlmost = () => {
    const progress = progressRef.current;
    const unfilled = Array.from({ length: puzzle.regionCount }, (_, r) => r).filter((r) => !progress.filled[r]);
    const last = unfilled.pop();
    if (last === undefined) return;
    const nextFilled = progress.filled.slice();
    for (const r of unfilled) nextFilled[r] = 1;
    const nextOrder = new Int32Array(progress.fillOrder.length + unfilled.length);
    nextOrder.set(progress.fillOrder);
    nextOrder.set(unfilled, progress.fillOrder.length);
    setProgress({ ...progress, filled: nextFilled, fillOrder: nextOrder, selectedColor: puzzle.regionColor[last] });
    setHintRequest((count) => count + 1);
  };

  const handleSelect = (color: number) => {
    setProgress({ ...progressRef.current, selectedColor: color });
    if (!kidMode) return;
    unlockAudio();
    // Picking colors 10 down to 1, with anything else in between, launches a rocket.
    const { state, done } = advanceCountdown(countdownRef.current, color + 1);
    countdownRef.current = state;
    if (!done) {
      speak(String(color + 1));
      return;
    }
    speak(String(color + 1), () =>
      speak(LIFT_OFF_SPEECH, () => {
        setLaunching(true);
        playRocketEngine();
      }),
    );
  };
  const endLaunch = useCallback(() => setLaunching(false), []);
  const toggleKidMode = () => {
    preferences.setKidMode(!kidMode);
    setKidMode(!kidMode);
    showNotice(kidMode ? KID_MODE_OFF_NOTICE : KID_MODE_ON_NOTICE);
  };
  const hintPress = useLongPress(KID_MODE_HOLD_MS, toggleKidMode, () => setHintRequest((count) => count + 1));
  const handleHintResult = (found: boolean) => {
    if (!found) showNotice(isBeads ? `Every one of these ${material.unit} is placed.` : NO_HINT_NOTICE);
  };
  const toggleFastPlacement = () => {
    preferences.setFastPlacement(!fastPlacement);
    setFastPlacement(!fastPlacement);
  };
  const { carried, startDrag } = usePieceDrag(boardRef, handleSelect, handleRegionTap);

  return (
    <div className="play">
      <header className="toolbar">
        <button type="button" className="button" onClick={leave(onExit)}>
          Gallery
        </button>
        <span className="progress-label">
          {name} | {percent}%
        </span>
        <div className="toolbar-actions">
          {!isComplete && (
            <button
              type="button"
              className={`hint-button${kidMode ? ' is-kid' : ''}${hintPress.holding ? ' is-holding' : ''}`}
              aria-label={kidMode ? 'Hint, kid mode on' : 'Hint'}
              aria-pressed={kidMode}
              title="Hint: show an area of this color. Hold for 3 seconds to switch kid mode."
              style={{ '--kid-hold-ms': `${KID_MODE_HOLD_MS}ms` } as CSSProperties}
              disabled={selectedColor === null}
              {...hintPress.handlers}
            >
              {kidMode ? <KidIcon /> : <HintIcon />}
            </button>
          )}
          {IS_DEV_CHANNEL && !isComplete && remaining > 1 && (
            <button type="button" className="button" title="Dev build: paint all but one area" onClick={devFillAlmost}>
              Fill
            </button>
          )}
          {isComplete && (
            <button type="button" className="button" onClick={() => setShowSave(true)}>
              Save to device
            </button>
          )}
          {canPeek && (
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
          )}
          {isBeads && (
            <button
              type="button"
              className="button icon-button board-button"
              aria-label="Board color"
              title="Board color"
              style={{ '--swatch': boardStyle(material.id, boardColor).color } as CSSProperties}
              onClick={() => setShowBoard(true)}
            />
          )}
          {isBeads && !isComplete && (
            <button
              type="button"
              className="button fast-toggle"
              aria-pressed={fastPlacement}
              title={`Drag across the board to place many ${material.unit} at once`}
              onClick={toggleFastPlacement}
            >
              Fast
            </button>
          )}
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
          handleRef={boardRef}
          fastPlacement={fastPlacement}
          kidMode={kidMode}
        />
        {burst && (
          <Confetti
            key={burst.id}
            colors={burst.colors}
            count={COLOR_DONE_CONFETTI}
            variant={isBeads ? material.id : 'paper'}
          />
        )}
        {notice && <div className="busy">{notice}</div>}
        {showFinish && (
          <FinishOverlay
            puzzle={puzzle}
            name={name}
            reward={reward}
            credit={project.data.credit}
            onRename={rename}
            onAdmire={() => setShowFinish(false)}
            onSaveImage={() => setShowSave(true)}
            onGallery={leave(onExit)}
            onHang={leave(() => onHang(project.meta.id))}
          />
        )}
      </main>
      {!isComplete && (
        <PaintTray
          puzzle={puzzle}
          filledArea={filledArea}
          selected={selectedColor}
          onSelect={handleSelect}
          onPiecePointerDown={isBeads ? startDrag : undefined}
        />
      )}
      {launching && <RocketLaunch palette={puzzle.palette} colorCount={puzzle.colorCount} onDone={endLaunch} />}
      {showBoard && (
        <BoardColorDialog
          material={material.id}
          value={boardColor}
          onChange={pickBoard}
          onClose={() => setShowBoard(false)}
        />
      )}
      {showSave && <SaveImageDialog name={name} puzzle={puzzle} filled={filled} onClose={() => setShowSave(false)} />}
      {carried && (
        <span
          className={`drag-piece piece piece-${material.id}`}
          aria-hidden="true"
          style={
            {
              left: carried.x,
              top: carried.y,
              width: carried.size,
              height: carried.size,
              fontSize: carried.size,
              '--swatch': paletteHex(puzzle.palette, carried.color),
            } as CSSProperties
          }
        />
      )}
    </div>
  );
}
