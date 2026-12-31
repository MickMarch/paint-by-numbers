import { useEffect, useMemo, useState } from 'react';
import type { Puzzle } from '../engine/pipeline';
import { materialInfo } from '../engine/materials';
import { creditLine, type PhotoCredit } from '../engine/dailyPhoto';
import { surpriseTheme } from '../engine/surprise';
import { paletteHex } from '../render/colorUtils';
import type { FinishReward } from '../storage/studio';
import { CoinIcon } from './CoinIcon';
import { Confetti } from './Confetti';

const MIN_FINISH_CONFETTI = 48;
const FINISH_CONFETTI_PER_COLOR = 3;

interface FinishOverlayProps {
  puzzle: Puzzle;
  name: string;
  /** Null when the coins are not known yet. */
  reward: FinishReward | null;
  credit?: PhotoCredit;
  /** Areas left in the wrong color; realistic paintings only. */
  mistakes?: number;
  onAdmire(): void;
  onSaveImage(): void;
  onGallery(): void;
  /** Opens My art and hangs the new painting with a flourish. */
  onHang(): void;
  onRename(name: string): Promise<void>;
}

/** Celebration shown once when the last area is painted. Confetti uses every color in the painting. */
const NAME_MAX_LENGTH = 60;
/** The card appears where the last stroke was tapped; a quick second tap must not press a button. */
const TAP_GUARD_MS = 700;

export function FinishOverlay({
  puzzle,
  name,
  reward,
  credit,
  mistakes,
  onAdmire,
  onSaveImage,
  onGallery,
  onHang,
  onRename,
}: FinishOverlayProps) {
  const [newName, setNewName] = useState('');
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setArmed(true), TAP_GUARD_MS);
    return () => window.clearTimeout(timer);
  }, []);
  // Any button keeps a typed name first; an empty field leaves the title as it is.
  const thenDo = (action: () => void) => async () => {
    if (!armed) return;
    const trimmed = newName.trim();
    if (trimmed && trimmed !== name) await onRename(trimmed);
    action();
  };
  const colors = useMemo(
    () => Array.from({ length: puzzle.colorCount }, (_, i) => paletteHex(puzzle.palette, i)),
    [puzzle],
  );
  const isGrid = puzzle.kind === 'beads';
  const material = materialInfo(puzzle.kind === 'beads' ? puzzle.material : undefined);
  const theme = surpriseTheme(puzzle.surpriseTheme);
  const count = Math.max(MIN_FINISH_CONFETTI, colors.length * FINISH_CONFETTI_PER_COLOR);

  return (
    <div className="finish-overlay" role="dialog" aria-modal="true" aria-labelledby="finish-title">
      <Confetti colors={colors} count={count} variant={isGrid ? material.id : 'paper'} />
      <div className="finish-card">
        <h2 id="finish-title">Finished!</h2>
        <p>
          {isGrid ? `You placed every piece of` : 'You painted'} <strong>{name}</strong>:{' '}
          {puzzle.regionCount.toLocaleString()} {isGrid ? material.unit : 'areas'} in {puzzle.colorCount} colors.
        </p>
        {mistakes !== undefined && (
          <p>
            {mistakes === 0
              ? 'Every color is right. Perfect!'
              : `${mistakes.toLocaleString()} of ${puzzle.regionCount.toLocaleString()} have incorrect colors.`}
          </p>
        )}
        {credit && (
          <p className="photo-credit">
            {credit.title && <span className="finish-title">{credit.title}</span>}
            <a href={credit.url} target="_blank" rel="noreferrer">
              {creditLine(credit)}
            </a>
          </p>
        )}
        {theme && (
          <p className="finish-theme">
            Your surprise theme was <strong>{theme.label}</strong>.
          </p>
        )}
        {reward && reward.painting + reward.milestone + reward.daily > 0 ? (
          <div className="finish-reward">
            <p className="finish-coins">
              <CoinIcon /> +{reward.painting} coins, and it now hangs in My art.
            </p>
            {reward.milestone > 0 && (
              <p className="finish-coins">
                <CoinIcon /> +{reward.milestone} milestone bonus
              </p>
            )}
            {reward.daily > 0 && (
              <p className="finish-coins">
                <CoinIcon /> +{reward.daily} first finish today
              </p>
            )}
          </div>
        ) : (
          <p>It now hangs in My art.</p>
        )}
        <label className="finish-name">
          <span>Give it a name?</span>
          <input
            type="text"
            value={newName}
            maxLength={NAME_MAX_LENGTH}
            placeholder={name}
            autoComplete="off"
            onChange={(event) => setNewName(event.target.value)}
          />
        </label>
        <div className="finish-actions">
          <button type="button" className="button primary finish-main" onClick={() => void thenDo(onHang)()}>
            Hang it up
          </button>
          <button type="button" className="button" onClick={() => void thenDo(onAdmire)()}>
            Admire it
          </button>
          <button type="button" className="button" onClick={() => void thenDo(onSaveImage)()}>
            Save to device
          </button>
          <button type="button" className="button finish-main" onClick={() => void thenDo(onGallery)()}>
            Back to gallery
          </button>
        </div>
      </div>
    </div>
  );
}
