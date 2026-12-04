import { COINS_PER_FINISHED_PAINTING, DEFAULT_EQUIPPED, shopItem, type Equipped } from '../studio/catalog';
import { STORES, dbGet, dbPut } from './db';
import type { ProjectMeta } from './projects';

const WALLET_ID = 'wallet';
const COMPLETE_PERCENT = 100;

/** Coins, bought decorations and what the showcase uses. One record per device. */
export interface Wallet {
  id: typeof WALLET_ID;
  coins: number;
  /** Paintings that already paid out, so each pays once even if remade or restored. */
  rewarded: string[];
  owned: string[];
  equipped: Equipped;
}

function emptyWallet(): Wallet {
  return { id: WALLET_ID, coins: 0, rewarded: [], owned: [], equipped: { ...DEFAULT_EQUIPPED } };
}

export function isFinished(project: ProjectMeta): boolean {
  return project.percent >= COMPLETE_PERCENT;
}

export async function loadWallet(): Promise<Wallet> {
  const stored = await dbGet<Wallet>(STORES.studio, WALLET_ID);
  return stored
    ? { ...emptyWallet(), ...stored, equipped: { ...DEFAULT_EQUIPPED, ...stored.equipped } }
    : emptyWallet();
}

/** Pays for every finished painting not yet paid for. Returns the wallet and the coins just earned. */
export async function rewardFinished(projects: ProjectMeta[]): Promise<{ wallet: Wallet; earned: number }> {
  const wallet = await loadWallet();
  const rewarded = new Set(wallet.rewarded);
  const fresh = projects.filter((project) => isFinished(project) && !rewarded.has(project.id));
  if (fresh.length === 0) return { wallet, earned: 0 };
  const earned = fresh.length * COINS_PER_FINISHED_PAINTING;
  const next: Wallet = {
    ...wallet,
    coins: wallet.coins + earned,
    rewarded: [...wallet.rewarded, ...fresh.map((project) => project.id)],
  };
  await dbPut(STORES.studio, next);
  return { wallet: next, earned };
}

export function ownsItem(wallet: Wallet, id: string): boolean {
  return shopItem(id)?.price === 0 || wallet.owned.includes(id);
}

/** Buys and equips an item. Returns null when it cannot be afforded. */
export async function buyItem(wallet: Wallet, id: string): Promise<Wallet | null> {
  const item = shopItem(id);
  if (!item || ownsItem(wallet, id) || wallet.coins < item.price) return null;
  const next: Wallet = {
    ...wallet,
    coins: wallet.coins - item.price,
    owned: [...wallet.owned, id],
    equipped: { ...wallet.equipped, [item.category]: id },
  };
  await dbPut(STORES.studio, next);
  return next;
}

export async function equipItem(wallet: Wallet, id: string): Promise<Wallet> {
  const item = shopItem(id);
  if (!item || !ownsItem(wallet, id)) return wallet;
  const next: Wallet = { ...wallet, equipped: { ...wallet.equipped, [item.category]: id } };
  await dbPut(STORES.studio, next);
  return next;
}

/** Adds coins without a painting; only offered on the dev channel for testing the shop. */
export async function grantCoins(wallet: Wallet, amount: number): Promise<Wallet> {
  const next: Wallet = { ...wallet, coins: wallet.coins + amount };
  await dbPut(STORES.studio, next);
  return next;
}

/** Combines a wallet from a backup with this device's, never losing coins or purchases. */
export function mergeWallets(local: Wallet, incoming: Partial<Wallet>): Wallet {
  return {
    ...local,
    coins: Math.max(local.coins, incoming.coins ?? 0),
    rewarded: [...new Set([...local.rewarded, ...(incoming.rewarded ?? [])])],
    owned: [...new Set([...local.owned, ...(incoming.owned ?? [])])],
  };
}
