import { useState } from 'react';
import { IS_DEV_CHANNEL } from '../channel';
import { ROOMS, roomInfo, shopItem, slotItems, type SlotId } from '../studio/catalog';
import {
  buyItem,
  devResetPurchases,
  enterRoom,
  equipItem,
  finishedCount,
  grantCoins,
  missingUpgrade,
  ownsItem,
  roomUnlocked,
  setDevUnlockAll,
  type Wallet,
} from '../storage/studio';
import { swatch } from '../studio/swatches';
import { CoinIcon } from './CoinIcon';
import { Dialog } from './Dialog';

/** Enough to try a good part of the shop on a test phone. */
const TEST_COINS = 500;
const ROOMS_TAB = 'rooms';

type Tab = SlotId | typeof ROOMS_TAB;

interface ShopDialogProps {
  wallet: Wallet;
  onWalletChange(wallet: Wallet): void;
  onClose(): void;
}

function PriceButton({
  price,
  label,
  affordable,
  onBuy,
}: {
  price: number;
  label: string;
  affordable: boolean;
  onBuy(): void;
}) {
  return (
    <button
      type="button"
      className="button primary shop-buy"
      disabled={!affordable}
      aria-label={`Buy ${label} for ${price} coins`}
      onClick={onBuy}
    >
      <CoinIcon /> {price}
    </button>
  );
}

/** The current room's shop, plus a tab for opening and visiting other rooms. */
export function ShopDialog({ wallet, onWalletChange, onClose }: ShopDialogProps) {
  const room = roomInfo(wallet.room);
  const [tab, setTab] = useState<Tab>(room.slots[0].id);
  const activeTab: Tab = tab === ROOMS_TAB || room.slots.some((slot) => slot.id === tab) ? tab : room.slots[0].id;

  const apply = async (next: Promise<Wallet | null>) => {
    const result = await next;
    if (result) onWalletChange(result);
  };

  const renderRooms = () =>
    ROOMS.map((option) => {
      const unlocked = roomUnlocked(wallet, option.id);
      const here = option.id === wallet.room;
      return (
        <li key={option.id} className="shop-item">
          <span className="shop-sample" style={{ background: swatch(`room.${option.id}`) }} />
          <span className="shop-text">
            <strong>{option.label}</strong>
            <span>
              {unlocked
                ? option.description
                : `Opens at ${option.unlockAt} finished paintings (${finishedCount(wallet)} so far).`}
            </span>
          </span>
          {here ? (
            <span className="shop-state">You are here</span>
          ) : unlocked ? (
            <button type="button" className="button" onClick={() => void apply(enterRoom(wallet, option.id))}>
              Go
            </button>
          ) : (
            <span className="shop-state" aria-label="Locked">
              {finishedCount(wallet)}/{option.unlockAt}
            </span>
          )}
        </li>
      );
    });

  const renderSlot = (slotId: SlotId) => {
    return slotItems(room.id, slotId).map((item) => {
      const owned = ownsItem(wallet, item.id);
      const inUse = wallet.equipped[room.id][slotId] === item.id;
      const needs = missingUpgrade(wallet, item.id);
      return (
        <li key={item.id} className="shop-item">
          <span className="shop-sample" style={{ background: swatch(item.id) }} />
          <span className="shop-text">
            <strong>{item.label}</strong>
            <span>{needs ? `Upgrade to ${shopItem(needs)?.label} first.` : item.description}</span>
          </span>
          {inUse ? (
            <span className="shop-state">In use</span>
          ) : owned ? (
            <button type="button" className="button" onClick={() => void apply(equipItem(wallet, item.id))}>
              Use
            </button>
          ) : (
            <PriceButton
              price={item.price}
              label={item.label}
              affordable={!needs && wallet.coins >= item.price}
              onBuy={() => void apply(buyItem(wallet, item.id))}
            />
          )}
        </li>
      );
    });
  };

  return (
    <Dialog title={`${room.label} shop`} onClose={onClose} closeLabel="Done">
      <p className="shop-balance">
        <CoinIcon /> <strong>{wallet.coins}</strong> coins. Finish paintings to earn more.
      </p>
      {IS_DEV_CHANNEL && (
        <div className="shop-dev">
          <strong>Dev build testing</strong>
          <button type="button" className="button" onClick={() => void apply(grantCoins(wallet, TEST_COINS))}>
            Add {TEST_COINS} coins
          </button>
          <label className="options-toggle">
            <input
              type="checkbox"
              checked={wallet.devUnlockAll}
              onChange={(event) => void apply(setDevUnlockAll(wallet, event.target.checked))}
            />
            Unlock every room
          </label>
          <button type="button" className="button" onClick={() => void apply(devResetPurchases(wallet))}>
            Reset all purchases
          </button>
        </div>
      )}
      <div className="segmented shop-tabs" role="tablist" aria-label="Shop sections">
        {room.slots.map((slot) => (
          <button
            key={slot.id}
            type="button"
            role="tab"
            aria-selected={activeTab === slot.id}
            className={activeTab === slot.id ? 'is-active' : ''}
            onClick={() => setTab(slot.id)}
          >
            {slot.label}
          </button>
        ))}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === ROOMS_TAB}
          className={activeTab === ROOMS_TAB ? 'is-active' : ''}
          onClick={() => setTab(ROOMS_TAB)}
        >
          Rooms
        </button>
      </div>
      <ul className="shop-items">{activeTab === ROOMS_TAB ? renderRooms() : renderSlot(activeTab)}</ul>
    </Dialog>
  );
}
