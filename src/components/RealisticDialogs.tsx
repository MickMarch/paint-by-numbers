import { useEffect, useState } from 'react';
import { REALISTIC } from '../engine/realistic';
import { CoinIcon } from './CoinIcon';
import { Dialog } from './Dialog';

/** The review appears under the last stroke's finger; a quick second tap must not submit. */
const TAP_GUARD_MS = 700;

export type PaidHelp = 'hint' | 'peek';

export const HELP_COST: Record<PaidHelp, number> = { hint: REALISTIC.hintCost, peek: REALISTIC.peekCost };

const HELP_COPY: Record<PaidHelp, { title: string; body: string; confirm: string }> = {
  hint: {
    title: 'Find a mistake?',
    body: `Hints work differently in realistic mode. For ${REALISTIC.hintCost} coins, this shows you one area painted in the wrong color. Every hint costs again.`,
    confirm: 'Show me',
  },
  peek: {
    title: 'Peek at the picture?',
    body: `For ${REALISTIC.peekCost} coins you get ${REALISTIC.peekSeconds} seconds with the Hold to peek button, starting when you first press it. Every peek costs again.`,
    confirm: 'Unlock peek',
  },
};

interface PaidHelpDialogProps {
  help: PaidHelp;
  /** What the painting pays now and after buying, when known. */
  payout: { now: number; after: number } | null;
  onConfirm(): void;
  onClose(): void;
}

export function PaidHelpDialog({ help, payout, onConfirm, onClose }: PaidHelpDialogProps) {
  const copy = HELP_COPY[help];
  return (
    <Dialog title={copy.title} onClose={onClose}>
      <p>{copy.body}</p>
      {payout && (
        <p className="payout-line">
          <CoinIcon />
          {payout.now === payout.after
            ? `This painting still pays ${payout.now} coins, its lowest payout when every color is right.`
            : `Comes off this painting's payout: ${payout.now} down to ${payout.after} coins.`}
        </p>
      )}
      <div className="dialog-choices">
        <button type="button" className="button primary dialog-save" onClick={onConfirm}>
          {copy.confirm} (-{HELP_COST[help]} coins)
        </button>
      </div>
    </Dialog>
  );
}

interface ReviewDialogProps {
  mistakes: number;
  areaCount: number;
  /** "areas" for paint, or the pixel art piece name. */
  unit: string;
  payout: { now: number; after: number } | null;
  onSubmit(): void;
  onClose(): void;
}

/** Shown once a realistic painting has no blank areas but some are wrong. */
export function ReviewDialog({ mistakes, areaCount, unit, payout, onSubmit, onClose }: ReviewDialogProps) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setArmed(true), TAP_GUARD_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <Dialog title="Everything is painted" onClose={() => armed && onClose()} closeLabel="Keep painting">
      <p>
        <strong>
          {mistakes.toLocaleString()} of {areaCount.toLocaleString()} {unit}
        </strong>{' '}
        {mistakes === 1 ? 'has an incorrect color' : 'have incorrect colors'}. Keep painting to find and fix them, or
        submit now and lose {REALISTIC.mistakePenalty} coins for each one.
      </p>
      {payout && (
        <p className="payout-line">
          <CoinIcon /> Submit now for {payout.after} coins, or fix everything for {payout.now}.
        </p>
      )}
      <div className="dialog-choices">
        <button type="button" className="button dialog-save" disabled={!armed} onClick={onSubmit}>
          Submit anyway
        </button>
      </div>
    </Dialog>
  );
}
