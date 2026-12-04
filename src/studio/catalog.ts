/**
 * Everything the showcase rooms can be decorated with, bought only with coins earned by finishing
 * paintings. There is no real money anywhere in the app. Each room has its own shop.
 */
export type RoomId = 'kitchen' | 'corkboard' | 'gallery' | 'museum';
export type SlotId = 'base' | 'holder' | 'frame' | 'surface' | 'light' | 'plate' | 'rope';
export type SignatureStyle = 'crayon' | 'plate';

export interface ShopItem {
  /** Unique across rooms: `room.slot.key`. */
  id: string;
  room: RoomId;
  slot: SlotId;
  /** The short name the 3D scene draws from. */
  key: string;
  label: string;
  description: string;
  /** Coins; 0 means the room starts with it. */
  price: number;
}

export interface SlotInfo {
  id: SlotId;
  label: string;
  /** Upgrades must be bought in order, and the newest replaces the old one. */
  upgrades: boolean;
}

export interface RoomInfo {
  id: RoomId;
  label: string;
  /** Header shown while the room is on screen. */
  title: string;
  description: string;
  /** Coins to open the room; 0 for the starting room. */
  price: number;
  slots: SlotInfo[];
  signature: SignatureStyle;
  /** Rooms where art is stuck up by hand can hang it crooked. */
  canHangCrooked: boolean;
}

/** Coins for a finished painting, by how many colors it has. More colors take longer to paint. */
const DIFFICULTY_COINS = [
  { maxColors: 14, coins: 15, label: 'Easy' },
  { maxColors: 20, coins: 25, label: 'Medium' },
  { maxColors: 26, coins: 40, label: 'Hard' },
  { maxColors: Infinity, coins: 60, label: 'Expert' },
] as const;

export function coinsForColors(colorCount: number): number {
  return (DIFFICULTY_COINS.find((level) => colorCount <= level.maxColors) ?? DIFFICULTY_COINS[0]).coins;
}

export const DIFFICULTY_REWARDS = DIFFICULTY_COINS.map(({ label, coins }) => ({ label, coins }));

const PAPER_SLOT: SlotInfo = { id: 'surface', label: 'Paper', upgrades: false };

export const ROOMS: readonly RoomInfo[] = [
  {
    id: 'kitchen',
    label: 'Kitchen',
    title: 'On the fridge',
    description: 'Where every artist starts.',
    price: 0,
    slots: [
      { id: 'base', label: 'Fridge', upgrades: true },
      { id: 'holder', label: 'Magnets', upgrades: false },
      PAPER_SLOT,
      { id: 'light', label: 'Lights', upgrades: false },
    ],
    signature: 'crayon',
    canHangCrooked: true,
  },
  {
    id: 'corkboard',
    label: 'Cork board',
    title: 'On the board',
    description: 'Pin it up with the rest.',
    price: 50,
    slots: [
      { id: 'base', label: 'Board', upgrades: true },
      { id: 'holder', label: 'Pins', upgrades: false },
      PAPER_SLOT,
      { id: 'light', label: 'Lights', upgrades: false },
    ],
    signature: 'crayon',
    canHangCrooked: true,
  },
  {
    id: 'gallery',
    label: 'Gallery',
    title: 'My gallery',
    description: 'Frames, canvas and a nameplate.',
    price: 120,
    slots: [
      { id: 'base', label: 'Walls', upgrades: true },
      { id: 'frame', label: 'Frames', upgrades: false },
      { id: 'surface', label: 'Canvas', upgrades: false },
      { id: 'light', label: 'Lights', upgrades: false },
      { id: 'plate', label: 'Nameplate', upgrades: true },
    ],
    signature: 'plate',
    canHangCrooked: false,
  },
  {
    id: 'museum',
    label: 'Museum',
    title: 'My museum',
    description: 'For true masterpieces.',
    price: 300,
    slots: [
      { id: 'base', label: 'Hall', upgrades: true },
      { id: 'rope', label: 'Rope', upgrades: true },
      { id: 'frame', label: 'Frames', upgrades: false },
      { id: 'surface', label: 'Canvas', upgrades: false },
      { id: 'light', label: 'Lights', upgrades: false },
      { id: 'plate', label: 'Nameplate', upgrades: true },
    ],
    signature: 'plate',
    canHangCrooked: false,
  },
];

type ItemSpec = [key: string, label: string, description: string, price: number];

const PAPERS: ItemSpec[] = [
  ['printer', 'Printer paper', 'Thin and well loved.', 0],
  ['sketch', 'Sketch paper', 'A little thicker, a little warmer.', 8],
  ['cardstock', 'Card stock', 'Stiff enough to stay flat.', 15],
  ['art', 'Art paper', 'Thick, creamy and textured.', 25],
];

const BOARD_PAPERS: ItemSpec[] = [
  ...PAPERS,
  ['laminated', 'Laminated', 'Sealed in glossy plastic, safe from spills.', 35],
];

const SPECS: Record<RoomId, Partial<Record<SlotId, ItemSpec[]>>> = {
  kitchen: {
    base: [
      ['old', 'Old fridge', 'It still keeps things cold.', 0],
      ['white', 'White fridge', 'Clean and glossy, new cabinets too.', 15],
      ['retro', 'Retro fridge', 'Rounded mint with chrome handles.', 35],
      ['steel', 'Steel fridge', 'Brushed steel in a modern kitchen.', 60],
    ],
    holder: [
      ['button', 'Button magnet', 'A trusty red magnet.', 0],
      ['clear-tape', 'Clear tape', 'Two strips on the corners.', 4],
      ['washi', 'Washi tape', 'Striped paper tape.', 8],
      ['heart', 'Heart magnet', 'A shiny red heart.', 15],
      ['star', 'Gold star magnet', 'For the best work.', 25],
    ],
    surface: PAPERS,
    light: [
      ['kitchen', 'Kitchen light', 'Bright and homey.', 0],
      ['night', 'Night light', 'Late night snack lighting.', 10],
    ],
  },
  corkboard: {
    base: [
      ['basic', 'Basic board', 'Plain cork with a metal edge.', 0],
      ['pine', 'Pine frame', 'A light wood border.', 20],
      ['oak', 'Oak frame', 'A wide dark oak border.', 40],
      ['grand', 'Grand board', 'Big, with brass corners.', 65],
    ],
    holder: [
      ['pushpin', 'Push pin', 'One pin in the middle.', 0],
      ['map', 'Map pins', 'Round heads in two corners.', 5],
      ['brass', 'Brass tacks', 'Four shiny corners.', 10],
      ['pearl', 'Pearl pins', 'Fancy pearl heads.', 18],
    ],
    surface: BOARD_PAPERS,
    light: [
      ['room', 'Room light', 'Plain and simple.', 0],
      ['desk', 'Desk lamp', 'A warm lamp from below.', 10],
      ['fairy', 'Fairy lights', 'A string of tiny bulbs.', 20],
      ['night', 'Moonlight', 'Cool light through a window.', 10],
    ],
  },
  gallery: {
    base: [
      ['plain', 'Plain wall', 'A blank wall and a concrete floor.', 0],
      ['painted', 'Painted wall', 'Warm paint and a wood floor.', 30],
      ['whitecube', 'White gallery', 'Bright white with track lights.', 60],
      ['loft', 'Brick loft', 'Exposed brick and dark wood.', 100],
    ],
    frame: [
      ['thin-black', 'Thin black frame', 'Simple and neat.', 0],
      ['pine', 'Pine frame', 'Light wood.', 15],
      ['oak', 'Oak frame', 'Wide warm wood.', 30],
      ['float', 'Float frame', 'The art floats inside.', 50],
    ],
    surface: [
      ['print', 'Paper print', 'Behind a mat.', 0],
      ['thin-canvas', 'Thin canvas', 'Stretched canvas, white edges.', 20],
      ['wrap', 'Gallery wrap', 'Deep canvas, the art wraps around.', 45],
    ],
    light: [
      ['daylight', 'Daylight', 'Soft and even.', 0],
      ['spotlight', 'Spotlight', 'A warm pool of light.', 25],
      ['sunset', 'Sunset', 'Golden light from the side.', 40],
    ],
    plate: [
      ['label', 'Paper label', 'A printed card.', 0],
      ['acrylic', 'Acrylic plate', 'Glossy black.', 15],
      ['aluminum', 'Brushed aluminum', 'Engraved metal.', 35],
    ],
  },
  museum: {
    base: [
      ['plain', 'Plain hall', 'It is a start.', 0],
      ['panelled', 'Panelled hall', 'Red walls and white mouldings.', 60],
      ['marble', 'Marble hall', 'Carved panels and a marble floor.', 120],
      ['gilded', 'Gilded hall', 'Gold carvings everywhere.', 200],
    ],
    rope: [
      ['plain', 'Plain rope', 'Keeps people back.', 0],
      ['velvet', 'Velvet rope', 'Red velvet and brass posts.', 40],
      ['royal', 'Royal rope', 'Thick crimson and gold posts.', 80],
    ],
    frame: [
      ['walnut', 'Walnut frame', 'Dark and dignified.', 0],
      ['gilt', 'Gilt frame', 'Classic gold.', 50],
      ['ornate', 'Ornate frame', 'Carved gold layers.', 100],
      ['baroque', 'Baroque frame', 'Deep, heavy, magnificent.', 160],
    ],
    surface: [
      ['fine', 'Fine canvas', 'Tight weave, white edges.', 0],
      ['linen', 'Linen', 'Natural linen sides.', 40],
      ['deep', 'Deep varnished', 'Thick, with a soft gloss.', 80],
    ],
    light: [
      ['daytime', 'Daytime', 'Light from high windows.', 0],
      ['spotlight', 'Spotlight', 'One focused beam.', 40],
      ['double', 'Double spotlight', 'Two beams cross the art.', 70],
    ],
    plate: [
      ['brass', 'Brass plate', 'Polished brass.', 0],
      ['bronze', 'Engraved bronze', 'Deep engraved letters.', 40],
      ['goldleaf', 'Gold leaf plate', 'Gilded with a carved border.', 80],
    ],
  },
};

export const SHOP_ITEMS: readonly ShopItem[] = ROOMS.flatMap((room) =>
  room.slots.flatMap((slot) =>
    (SPECS[room.id][slot.id] ?? []).map(([key, label, description, price]) => ({
      id: `${room.id}.${slot.id}.${key}`,
      room: room.id,
      slot: slot.id,
      key,
      label,
      description,
      price,
    })),
  ),
);

export type RoomEquipped = Partial<Record<SlotId, string>>;
export type Equipped = Record<RoomId, RoomEquipped>;

export const STARTING_ROOM: RoomId = 'kitchen';

export function roomInfo(id: RoomId): RoomInfo {
  return ROOMS.find((room) => room.id === id) ?? ROOMS[0];
}

export function shopItem(id: string): ShopItem | undefined {
  return SHOP_ITEMS.find((item) => item.id === id);
}

export function slotItems(room: RoomId, slot: SlotId): ShopItem[] {
  return SHOP_ITEMS.filter((item) => item.room === room && item.slot === slot);
}

/** Free items each room starts with. */
export function defaultEquipped(): Equipped {
  const equipped = {} as Equipped;
  for (const room of ROOMS) {
    equipped[room.id] = {};
    for (const slot of room.slots) equipped[room.id][slot.id] = slotItems(room.id, slot.id)[0]?.id;
  }
  return equipped;
}

/** What the 3D scene draws for a room: the short key per slot. */
export type RoomLook = Partial<Record<SlotId, string>>;

export function roomLook(room: RoomId, equipped: RoomEquipped): RoomLook {
  const look: RoomLook = {};
  for (const slot of roomInfo(room).slots) {
    const item = shopItem(equipped[slot.id] ?? '') ?? slotItems(room, slot.id)[0];
    if (item) look[slot.id] = item.key;
  }
  return look;
}
