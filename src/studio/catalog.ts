/**
 * Things the showcase can be decorated with, bought only with coins earned by finishing
 * paintings. There is no real money anywhere in the app.
 */
export type ShopCategory = 'room' | 'frame' | 'light' | 'paper';

export interface ShopItem {
  id: string;
  category: ShopCategory;
  label: string;
  description: string;
  /** Coins; 0 means everyone starts with it. */
  price: number;
}

export const COINS_PER_FINISHED_PAINTING = 20;

export const SHOP_CATEGORIES: readonly { id: ShopCategory; label: string }[] = [
  { id: 'room', label: 'Rooms' },
  { id: 'frame', label: 'Frames' },
  { id: 'light', label: 'Lights' },
  { id: 'paper', label: 'Paper' },
];

export const SHOP_ITEMS: readonly ShopItem[] = [
  { id: 'fridge', category: 'room', label: 'Fridge', description: 'Where every artist starts.', price: 0 },
  { id: 'gallery', category: 'room', label: 'Gallery wall', description: 'A bright wall and a wood floor.', price: 50 },
  { id: 'museum', category: 'room', label: 'Museum', description: 'Deep red walls for masterpieces.', price: 120 },

  { id: 'magnet', category: 'frame', label: 'Magnet', description: 'A trusty fridge magnet.', price: 0 },
  { id: 'tape', category: 'frame', label: 'Tape', description: 'Two strips of washi tape.', price: 10 },
  { id: 'wood', category: 'frame', label: 'Wood frame', description: 'Warm wood with a white mat.', price: 30 },
  { id: 'modern', category: 'frame', label: 'Modern frame', description: 'Thin black frame, wide mat.', price: 40 },
  { id: 'gold', category: 'frame', label: 'Gold frame', description: 'Fancy and shiny.', price: 80 },

  { id: 'daylight', category: 'light', label: 'Daylight', description: 'Plain and simple.', price: 0 },
  {
    id: 'spotlight',
    category: 'light',
    label: 'Spotlight',
    description: 'A warm pool of light on the art.',
    price: 30,
  },
  { id: 'evening', category: 'light', label: 'Evening', description: 'Cozy golden glow.', price: 40 },

  { id: 'crinkled', category: 'paper', label: 'Crinkled paper', description: 'Loved and a bit crumpled.', price: 0 },
  { id: 'smooth', category: 'paper', label: 'Smooth paper', description: 'Fresh from the pack.', price: 15 },
  { id: 'canvas', category: 'paper', label: 'Canvas', description: 'Woven like a real painting.', price: 35 },
  { id: 'watercolor', category: 'paper', label: 'Watercolor paper', description: 'Soft, grainy texture.', price: 35 },
];

export type Equipped = Record<ShopCategory, string>;

export const DEFAULT_EQUIPPED: Equipped = { room: 'fridge', frame: 'magnet', light: 'daylight', paper: 'crinkled' };

export function shopItem(id: string): ShopItem | undefined {
  return SHOP_ITEMS.find((item) => item.id === id);
}
