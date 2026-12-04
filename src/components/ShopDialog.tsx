import { useState } from 'react';
import { SHOP_CATEGORIES, SHOP_ITEMS, type ShopCategory } from '../studio/catalog';
import { buyItem, equipItem, ownsItem, type Wallet } from '../storage/studio';
import { CoinIcon } from './CoinIcon';
import { Dialog } from './Dialog';

interface ShopDialogProps {
  wallet: Wallet;
  onWalletChange(wallet: Wallet): void;
  onClose(): void;
}

/** Decorations bought with coins earned by finishing paintings. */
export function ShopDialog({ wallet, onWalletChange, onClose }: ShopDialogProps) {
  const [category, setCategory] = useState<ShopCategory>(SHOP_CATEGORIES[0].id);
  const items = SHOP_ITEMS.filter((item) => item.category === category);

  const handleBuy = async (id: string) => {
    const next = await buyItem(wallet, id);
    if (next) onWalletChange(next);
  };
  const handleEquip = async (id: string) => onWalletChange(await equipItem(wallet, id));

  return (
    <Dialog title="Shop" onClose={onClose} closeLabel="Done">
      <p className="shop-balance">
        <CoinIcon /> <strong>{wallet.coins}</strong> coins. Finish paintings to earn more.
      </p>
      <div className="segmented shop-tabs" role="tablist" aria-label="Shop sections">
        {SHOP_CATEGORIES.map((option) => (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={category === option.id}
            className={category === option.id ? 'is-active' : ''}
            onClick={() => setCategory(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <ul className="shop-items">
        {items.map((item) => {
          const owned = ownsItem(wallet, item.id);
          const equipped = wallet.equipped[item.category] === item.id;
          const affordable = wallet.coins >= item.price;
          return (
            <li key={item.id} className="shop-item">
              <span className={`shop-sample sample-${item.id}`} aria-hidden="true" />
              <span className="shop-text">
                <strong>{item.label}</strong>
                <span>{item.description}</span>
              </span>
              {equipped ? (
                <span className="shop-state">In use</span>
              ) : owned ? (
                <button type="button" className="button" onClick={() => void handleEquip(item.id)}>
                  Use
                </button>
              ) : (
                <button
                  type="button"
                  className="button primary shop-buy"
                  disabled={!affordable}
                  aria-label={`Buy ${item.label} for ${item.price} coins`}
                  onClick={() => void handleBuy(item.id)}
                >
                  <CoinIcon /> {item.price}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
