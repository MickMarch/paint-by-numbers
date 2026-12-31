import {
  ROOMS,
  STARTING_ROOM,
  coinsForPuzzle,
  defaultEquipped,
  roomInfo,
  shopItem,
  slotItems,
  type Equipped,
  type RoomId,
  type RoomInfo,
} from '../studio/catalog';
import type { Puzzle } from '../engine/pipeline';
import { countMistakes, type RealisticOutcome } from '../engine/realistic';
import { IS_DEV_CHANNEL } from '../channel';
import { STORES, dbGet, dbPut } from './db';
import { loadProject, type ProjectMeta } from './projects';

const WALLET_ID = 'wallet';
/** Version 2 gave each room its own shop. Older wallets are started over. */
const WALLET_VERSION = 2;
const COMPLETE_PERCENT = 100;
/** Share of a painting's coins paid for repainting it: full with new settings, half for the same ones. */
const REPAINT_SHARE = { changed: 1, same: 0.5 };
/** Version 3 pays by areas painted with matching prices; older balances are scaled to keep their buying power. */
const ECONOMY_VERSION = 3;
const LEGACY_COIN_SCALE: Record<number, number> = { 1: 1.5, 2: 0.3 };
/** A bonus every this many finished paintings, counting repaints. */
const MILESTONE = { every: 10, coins: 50 };
/** Paid once a day, for the first painting finished that day. */
const DAILY_BONUS_COINS = 10;
const DAY_PAD = 2;

/** Coins, bought decorations and showcase options. One record per device. */
export interface Wallet {
  id: typeof WALLET_ID;
  version: typeof WALLET_VERSION;
  coins: number;
  /** Which coin economy the balance is counted in. */
  economy: number;
  /** Local day (YYYY-MM-DD) the daily bonus was last paid. */
  bonusDay: string | null;
  /** Paintings that already paid out (or were finished before coins), so each pays at most once. */
  rewarded: string[];
  /** When each painting was last finished, for the signature. Kept after a painting is deleted. */
  finishedAt: Record<string, number>;
  /** Every completion ever, counting repaints and deleted paintings; unlocks rooms. */
  completedTotal: number;
  /** Paintings remade in place, with the share of coins finishing one again pays. */
  repainting: Record<string, number>;
  /** Paintings finished before coins existed are recorded once, without paying. */
  baselineDone: boolean;
  owned: string[];
  room: RoomId;
  /** Rooms the player has opened, so newly unlocked ones can be marked as new. */
  seenRooms: RoomId[];
  equipped: Equipped;
  crooked: Partial<Record<RoomId, boolean>>;
  artistName: string;
  showSignature: boolean;
  showDate: boolean;
  /** Dev builds only: opens every room regardless of paintings finished. */
  devUnlockAll: boolean;
}

function emptyWallet(): Wallet {
  return {
    id: WALLET_ID,
    version: WALLET_VERSION,
    coins: 0,
    economy: ECONOMY_VERSION,
    bonusDay: null,
    rewarded: [],
    finishedAt: {},
    completedTotal: 0,
    repainting: {},
    baselineDone: false,
    owned: [],
    room: STARTING_ROOM,
    seenRooms: [STARTING_ROOM],
    equipped: defaultEquipped(),
    crooked: { kitchen: true, corkboard: true },
    artistName: '',
    showSignature: true,
    showDate: true,
    devUnlockAll: false,
  };
}

export function isFinished(project: ProjectMeta): boolean {
  return project.percent >= COMPLETE_PERCENT;
}

async function saveWallet(wallet: Wallet): Promise<Wallet> {
  await dbPut(STORES.studio, wallet);
  return wallet;
}

export async function loadWallet(): Promise<Wallet> {
  const stored = await dbGet<Partial<Wallet>>(STORES.studio, WALLET_ID);
  if (!stored || stored.version !== WALLET_VERSION) return emptyWallet();
  const base = emptyWallet();
  const equipped = { ...base.equipped };
  for (const room of Object.keys(equipped) as RoomId[]) {
    equipped[room] = { ...equipped[room], ...stored.equipped?.[room] };
  }
  // Wallets from before the all-time counter start from the paintings they remember.
  const completedTotal = stored.completedTotal ?? Object.keys(stored.finishedAt ?? {}).length;
  // The first version listed repaints without a share.
  const repainting: Record<string, number> = Array.isArray(stored.repainting)
    ? Object.fromEntries((stored.repainting as string[]).map((id) => [id, REPAINT_SHARE.changed]))
    : { ...stored.repainting };
  const coins = currentCoins(stored);
  const wallet = {
    ...base,
    ...stored,
    coins,
    economy: ECONOMY_VERSION,
    equipped,
    completedTotal,
    repainting,
  } as Wallet;
  return roomUnlocked(wallet, wallet.room) ? wallet : { ...wallet, room: STARTING_ROOM };
}

/** Coins from a wallet saved under an older economy, in today's values. */
function currentCoins(stored: Partial<Wallet>): number {
  const coins = stored.coins ?? 0;
  const scale = LEGACY_COIN_SCALE[stored.economy ?? 1] ?? 1;
  return Math.floor(coins * scale);
}

function localDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(DAY_PAD, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function paintingCoins(id: string): Promise<number> {
  const project = await loadProject(id).catch(() => null);
  if (!project) return 0;
  const { puzzle } = project.data;
  const { realistic } = project.progress;
  if (!realistic) return coinsForPuzzle(puzzle);
  return coinsForPuzzle(puzzle, { spent: realistic.spent, mistakes: countMistakes(puzzle, realistic.painted) });
}

export interface Bonuses {
  milestone: number;
  daily: number;
}

/** Bonuses for finishing this many more paintings today. */
function bonusesFor(wallet: Wallet, completions: number, today: string): Bonuses {
  if (completions === 0) return { milestone: 0, daily: 0 };
  const before = finishedCount(wallet);
  const milestones = Math.floor((before + completions) / MILESTONE.every) - Math.floor(before / MILESTONE.every);
  return {
    milestone: milestones * MILESTONE.coins,
    daily: wallet.bonusDay === today ? 0 : DAILY_BONUS_COINS,
  };
}

export interface FinishReward extends Bonuses {
  painting: number;
}

/** What finishing this painting is about to pay, shown before the wallet records it. */
export function upcomingReward(
  wallet: Wallet,
  id: string,
  puzzle: Pick<Puzzle, 'kind' | 'regionCount' | 'realistic'>,
  outcome?: RealisticOutcome,
): FinishReward {
  const share = id in wallet.repainting ? wallet.repainting[id] : wallet.rewarded.includes(id) ? 0 : 1;
  if (share === 0) return { painting: 0, milestone: 0, daily: 0 };
  return {
    painting: Math.floor(coinsForPuzzle(puzzle, outcome) * share),
    ...bonusesFor(wallet, 1, localDay(new Date())),
  };
}

/**
 * Pays for every newly finished painting. The first run only records paintings that were already
 * finished, so coins start counting from this version on. Returns the wallet and the coins earned.
 */
export async function rewardFinished(projects: ProjectMeta[]): Promise<{ wallet: Wallet; earned: number }> {
  const wallet = await loadWallet();
  const rewarded = new Set(wallet.rewarded);
  const finishedNow = projects.filter(isFinished);
  const fresh = finishedNow.filter((project) => !rewarded.has(project.id));
  const repainted = finishedNow.filter((project) => project.id in wallet.repainting);
  if (fresh.length === 0 && repainted.length === 0 && wallet.baselineDone) return { wallet, earned: 0 };
  let earned = 0;
  const today = localDay(new Date());
  let bonusDay = wallet.bonusDay;
  if (wallet.baselineDone) {
    for (const project of fresh) earned += await paintingCoins(project.id);
    for (const project of repainted) {
      earned += Math.floor((await paintingCoins(project.id)) * wallet.repainting[project.id]);
    }
    const bonuses = bonusesFor(wallet, fresh.length + repainted.length, today);
    earned += bonuses.milestone + bonuses.daily;
    if (bonuses.daily > 0) bonusDay = today;
  }
  const finishedAt = { ...wallet.finishedAt };
  for (const project of fresh) finishedAt[project.id] ??= project.updatedAt;
  for (const project of repainted) finishedAt[project.id] = project.updatedAt;
  const next: Wallet = {
    ...wallet,
    coins: wallet.coins + earned,
    bonusDay,
    rewarded: [...wallet.rewarded, ...fresh.map((project) => project.id)],
    finishedAt,
    completedTotal: wallet.completedTotal + fresh.length + repainted.length,
    repainting: Object.fromEntries(
      Object.entries(wallet.repainting).filter(([id]) => !repainted.some((project) => project.id === id)),
    ),
    baselineDone: true,
  };
  return { wallet: await saveWallet(next), earned };
}

/** Paintings ever finished on this device, including repaints and ones since deleted. */
export function finishedCount(wallet: Wallet): number {
  return Math.max(wallet.completedTotal, Object.keys(wallet.finishedAt).length);
}

/** A finished painting is being remade in place, so finishing it again counts and pays again. */
export async function markRepainting(id: string, settingsChanged: boolean): Promise<Wallet> {
  const wallet = await loadWallet();
  if (!wallet.rewarded.includes(id)) return wallet;
  const share = settingsChanged ? REPAINT_SHARE.changed : REPAINT_SHARE.same;
  return saveWallet({ ...wallet, repainting: { ...wallet.repainting, [id]: share } });
}

export interface RoomProgress {
  room: RoomInfo;
  /** Paintings still to finish. */
  remaining: number;
  /** 0 to 1, from the last room opened to this one. */
  share: number;
}

/** The next room to open, ignoring the dev unlock, or null once every room is open. */
export function nextRoomProgress(wallet: Wallet): RoomProgress | null {
  const count = finishedCount(wallet);
  const index = ROOMS.findIndex((room) => room.unlockAt > count);
  if (index < 0) return null;
  const room = ROOMS[index];
  const from = index > 0 ? ROOMS[index - 1].unlockAt : 0;
  return { room, remaining: room.unlockAt - count, share: (count - from) / (room.unlockAt - from) };
}

export function roomUnlocked(wallet: Wallet, room: RoomId): boolean {
  return (IS_DEV_CHANNEL && wallet.devUnlockAll) || finishedCount(wallet) >= roomInfo(room).unlockAt;
}

export function ownsItem(wallet: Wallet, id: string): boolean {
  return shopItem(id)?.price === 0 || wallet.owned.includes(id);
}

/** Upgrades must be bought in order; returns the item that has to come first, if any. */
export function missingUpgrade(wallet: Wallet, id: string): string | null {
  const item = shopItem(id);
  if (!item) return null;
  const slot = roomInfo(item.room).slots.find((candidate) => candidate.id === item.slot);
  if (!slot?.upgrades) return null;
  const ladder = slotItems(item.room, item.slot);
  const previous = ladder[ladder.indexOf(item) - 1];
  return previous && !ownsItem(wallet, previous.id) ? previous.id : null;
}

/** Buys and equips an item. Returns null when it cannot be bought. */
export async function buyItem(wallet: Wallet, id: string): Promise<Wallet | null> {
  const item = shopItem(id);
  if (!item || ownsItem(wallet, id) || wallet.coins < item.price || missingUpgrade(wallet, id)) return null;
  return saveWallet({
    ...wallet,
    coins: wallet.coins - item.price,
    owned: [...wallet.owned, id],
    equipped: { ...wallet.equipped, [item.room]: { ...wallet.equipped[item.room], [item.slot]: id } },
  });
}

export async function equipItem(wallet: Wallet, id: string): Promise<Wallet> {
  const item = shopItem(id);
  if (!item || !ownsItem(wallet, id)) return wallet;
  return saveWallet({
    ...wallet,
    equipped: { ...wallet.equipped, [item.room]: { ...wallet.equipped[item.room], [item.slot]: id } },
  });
}

export async function enterRoom(wallet: Wallet, room: RoomId): Promise<Wallet> {
  if (!roomUnlocked(wallet, room)) return wallet;
  const seenRooms = wallet.seenRooms.includes(room) ? wallet.seenRooms : [...wallet.seenRooms, room];
  return saveWallet({ ...wallet, room, seenRooms });
}

/** Rooms the player can visit right now. Locked rooms stay hidden so each one is a surprise. */
export function unlockedRooms(wallet: Wallet): RoomId[] {
  return ROOMS.filter((room) => roomUnlocked(wallet, room.id)).map((room) => room.id);
}

export function isNewRoom(wallet: Wallet, room: RoomId): boolean {
  return roomUnlocked(wallet, room) && !wallet.seenRooms.includes(room);
}

export type WalletOptions = Pick<Wallet, 'artistName' | 'showSignature' | 'showDate' | 'crooked'>;

export async function updateOptions(wallet: Wallet, options: Partial<WalletOptions>): Promise<Wallet> {
  return saveWallet({ ...wallet, ...options });
}

/** Dev builds only: opens or closes every room for testing. */
export async function setDevUnlockAll(wallet: Wallet, devUnlockAll: boolean): Promise<Wallet> {
  const next = { ...wallet, devUnlockAll };
  return saveWallet(roomUnlocked(next, next.room) ? next : { ...next, room: STARTING_ROOM });
}

/** Dev builds only: forgets every purchase so buying can be tested again. Coins are kept. */
export async function devResetPurchases(wallet: Wallet): Promise<Wallet> {
  return saveWallet({ ...wallet, owned: [], equipped: defaultEquipped() });
}

/** Adds coins without a painting; only offered on the dev channel for testing the shop. */
export async function grantCoins(wallet: Wallet, amount: number): Promise<Wallet> {
  return saveWallet({ ...wallet, coins: wallet.coins + amount });
}

/** Combines a wallet from a backup with this device's, never losing coins or purchases. */
export function mergeWallets(local: Wallet, incoming: Partial<Wallet>): Wallet {
  if (incoming.version !== WALLET_VERSION) return local;
  const finishedAt = { ...incoming.finishedAt, ...local.finishedAt };
  return {
    ...local,
    coins: Math.max(local.coins, currentCoins(incoming)),
    rewarded: [...new Set([...local.rewarded, ...(incoming.rewarded ?? [])])],
    finishedAt,
    completedTotal: Math.max(local.completedTotal, incoming.completedTotal ?? 0, Object.keys(finishedAt).length),
    owned: [...new Set([...local.owned, ...(incoming.owned ?? [])])],
    artistName: local.artistName || incoming.artistName || '',
  };
}
