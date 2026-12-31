import type { Puzzle } from './pipeline';

/** Realistic mode: any color goes anywhere, and nothing says whether it was right until the end. */
export const REALISTIC = {
  payoutMultiplier: 3,
  /** Share of the full payout one hint costs, rounded up to whole coins. */
  hintPercent: 5,
  /** A peek costs this many hints. */
  hintsPerPeek: 2,
  peekSeconds: 5,
  mistakePenalty: 10,
} as const;

/** Paint value of an area with no paint; palette color c is stored as c + 1. */
export const BLANK = 0;
/** Steps kept for undo, so long paintings stay quick to save. */
const MAX_UNDO_STEPS = 200;

interface PaintEdit {
  region: number;
  from: number;
  to: number;
}
/** Edits undone together: one tap, or everything a drag covered. */
type PaintStep = PaintEdit[];

export interface RealisticProgress {
  /** What the player put in each area: BLANK or palette color + 1. */
  painted: Uint8Array;
  undo: PaintStep[];
  redo: PaintStep[];
  /** Coins taken off the payout by hints and peeks. */
  spent: number;
  submitted: boolean;
}

/** What lowers a realistic painting's payout. */
export interface RealisticOutcome {
  spent: number;
  mistakes: number;
}

export function freshRealistic(regionCount: number): RealisticProgress {
  return { painted: new Uint8Array(regionCount), undo: [], redo: [], spent: 0, submitted: false };
}

export function isMistake(puzzle: Pick<Puzzle, 'regionColor'>, painted: Uint8Array, region: number): boolean {
  return painted[region] !== BLANK && painted[region] !== puzzle.regionColor[region] + 1;
}

export function countMistakes(puzzle: Pick<Puzzle, 'regionColor' | 'regionCount'>, painted: Uint8Array): number {
  let mistakes = 0;
  for (let r = 0; r < puzzle.regionCount; r++) if (isMistake(puzzle, painted, r)) mistakes++;
  return mistakes;
}

/** Paints or blanks one area. `continuing` adds it to the previous undo step, for drags. */
export function paintArea(
  state: RealisticProgress,
  region: number,
  paint: number,
  continuing: boolean,
): RealisticProgress {
  const painted = state.painted.slice();
  const edit: PaintEdit = { region, from: painted[region], to: paint };
  painted[region] = paint;
  const last = continuing ? state.undo.at(-1) : undefined;
  const undo = last ? [...state.undo.slice(0, -1), [...last, edit]] : [...state.undo, [edit]].slice(-MAX_UNDO_STEPS);
  return { ...state, painted, undo, redo: [] };
}

export function undoStep(state: RealisticProgress): RealisticProgress {
  const step = state.undo.at(-1);
  if (!step) return state;
  const painted = state.painted.slice();
  for (const { region, from } of [...step].reverse()) painted[region] = from;
  return { ...state, painted, undo: state.undo.slice(0, -1), redo: [...state.redo, step] };
}

export function redoStep(state: RealisticProgress): RealisticProgress {
  const step = state.redo.at(-1);
  if (!step) return state;
  const painted = state.painted.slice();
  for (const { region, to } of step) painted[region] = to;
  return { ...state, painted, undo: [...state.undo, step], redo: state.redo.slice(0, -1) };
}

const PERCENT = 100;

export interface HelpCosts {
  hint: number;
  peek: number;
}

/** What help costs on a painting that pays `fullPayout` when nothing has been spent and every color is right. */
export function helpCosts(fullPayout: number): HelpCosts {
  const hint = Math.ceil((fullPayout * REALISTIC.hintPercent) / PERCENT);
  return { hint, peek: hint * REALISTIC.hintsPerPeek };
}

/** Hints and peeks never push the payout under the normal one; mistakes left in still can, down to nothing. */
export function realisticCoins(normalCoins: number, { spent, mistakes }: RealisticOutcome): number {
  const earned = Math.max(normalCoins, normalCoins * REALISTIC.payoutMultiplier - spent);
  return Math.max(0, earned - mistakes * REALISTIC.mistakePenalty);
}

/** The puzzle with the player's own colors where they painted, for showing the picture as it really turned out. */
export function asPainted<P extends Puzzle>(puzzle: P, realistic: RealisticProgress | undefined): P {
  if (!realistic) return puzzle;
  const regionColor = puzzle.regionColor.map((color, r) =>
    realistic.painted[r] === BLANK ? color : realistic.painted[r] - 1,
  );
  return { ...puzzle, regionColor };
}
