import { realisticCoins, type RealisticOutcome } from '../engine/realistic';
import { DEFAULT_PUZZLE_KIND, type PuzzleKind } from '../engine/config';
import type { Puzzle } from '../engine/pipeline';

/**
 * Everything the showcase rooms can be decorated with, bought only with coins earned by finishing
 * paintings. There is no real money anywhere in the app. Rooms open as more paintings are finished,
 * and each room has its own shop.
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
  description: string;
  /** Finished paintings needed to open the room. Rooms are never bought. */
  unlockAt: number;
  slots: SlotInfo[];
  signature: SignatureStyle;
  /** Rooms where art is stuck up by hand can hang it crooked. */
  canHangCrooked: boolean;
}

/** One coin per this many painted areas or placed grid cells. Grid cells are quick to drag in, so they pay less each. */
const UNITS_PER_COIN: Record<PuzzleKind, number> = { paint: 5, beads: 55 };
/** Even a tiny picture is worth something. */
const MIN_PAINTING_COINS = 5;
const FLAWLESS: RealisticOutcome = { spent: 0, mistakes: 0 };

/** Coins for a finished painting: more areas or cells take longer, so they pay more. */
export function coinsForPuzzle(
  puzzle: Pick<Puzzle, 'kind' | 'regionCount' | 'realistic'>,
  outcome: RealisticOutcome = FLAWLESS,
  /** Part of the coins a repaint pays; costs and penalties are taken off in full afterwards. */
  share = 1,
): number {
  const perCoin = UNITS_PER_COIN[puzzle.kind ?? DEFAULT_PUZZLE_KIND];
  const coins = Math.floor(Math.max(MIN_PAINTING_COINS, Math.floor(puzzle.regionCount / perCoin)) * share);
  return puzzle.realistic ? realisticCoins(coins, outcome) : coins;
}

const PAPER_SLOT: SlotInfo = { id: 'surface', label: 'Paper', upgrades: false };

export const ROOMS: readonly RoomInfo[] = [
  {
    id: 'kitchen',
    label: 'Kitchen',
    description: 'Where every artist starts.',
    unlockAt: 1,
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
    description: 'Pin it up with the rest.',
    unlockAt: 8,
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
    description: 'Frames, canvas and a nameplate.',
    unlockAt: 20,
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
    description: 'For true masterpieces.',
    unlockAt: 40,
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

/** The same papers in both rooms; each room up the ladder charges a little more. */
function papers([sketch, cardstock, art]: [number, number, number]): ItemSpec[] {
  return [
    ['printer', 'Printer paper', 'Thin and well loved.', 0],
    ['sketch', 'Sketch paper', 'A little thicker, a little warmer.', sketch],
    ['cardstock', 'Card stock', 'Stiff enough to stay flat.', cardstock],
    ['art', 'Art paper', 'Thick, creamy and textured.', art],
  ];
}

const SPECS: Record<RoomId, Partial<Record<SlotId, ItemSpec[]>>> = {
  kitchen: {
    base: [
      ['old', 'Old fridge', 'It still keeps things cold.', 0],
      ['white', 'White fridge', 'Clean and glossy, new cabinets too.', 50],
      ['retro', 'Retro fridge', 'Rounded mint with chrome handles.', 80],
      ['steel', 'Steel fridge', 'Brushed steel in a modern kitchen.', 115],
    ],
    holder: [
      ['button', 'Button magnet', 'A trusty red magnet.', 0],
      ['clear-tape', 'Clear tape', 'Two strips on the corners.', 30],
      ['washi', 'Washi tape', 'Striped paper tape.', 35],
      ['heart', 'Heart magnet', 'A shiny red heart.', 50],
      ['star', 'Gold star magnet', 'For the best work.', 60],
    ],
    surface: papers([35, 50, 60]),
    light: [
      ['kitchen', 'Kitchen light', 'Bright and homey.', 0],
      ['night', 'Night light', 'Late night snack lighting.', 40],
    ],
  },
  corkboard: {
    base: [
      ['basic', 'Basic board', 'Plain cork with a metal edge.', 0],
      ['pine', 'Pine frame', 'A light wood border.', 55],
      ['oak', 'Oak frame', 'A wide dark oak border.', 90],
      ['grand', 'Grand board', 'Big, with brass corners.', 140],
    ],
    holder: [
      ['pushpin', 'Push pin', 'One pin in the middle.', 0],
      ['map', 'Map pins', 'Round heads in two corners.', 35],
      ['brass', 'Brass tacks', 'Four shiny corners.', 45],
      ['pearl', 'Pearl pins', 'Fancy pearl heads.', 70],
    ],
    surface: papers([40, 50, 70]),
    light: [
      ['room', 'Room light', 'Plain and simple.', 0],
      ['desk', 'Desk lamp', 'A warm lamp from below.', 45],
      ['fairy', 'Fairy lights', 'A string of tiny bulbs.', 60],
      ['night', 'Moonlight', 'Cool light through a window.', 45],
    ],
  },
  gallery: {
    base: [
      ['plain', 'Plain wall', 'A blank wall and a concrete floor.', 0],
      ['painted', 'Painted wall', 'Warm paint and a wood floor.', 70],
      ['whitecube', 'White gallery', 'Bright white with track lights.', 115],
      ['loft', 'Brick loft', 'Exposed brick and dark wood.', 175],
    ],
    frame: [
      ['thin-black', 'Thin black frame', 'Simple and neat.', 0],
      ['pine', 'Pine frame', 'Light wood.', 55],
      ['oak', 'Oak frame', 'Wide warm wood.', 80],
      ['float', 'Float frame', 'The art floats inside.', 110],
    ],
    surface: [
      ['print', 'Paper print', 'Behind a mat.', 0],
      ['thin-canvas', 'Thin canvas', 'Stretched canvas, white edges.', 60],
      ['wrap', 'Gallery wrap', 'Deep canvas, the art wraps around.', 100],
    ],
    light: [
      ['daylight', 'Daylight', 'Soft and even.', 0],
      ['spotlight', 'Spotlight', 'A warm pool of light.', 70],
      ['sunset', 'Sunset', 'Golden light from the side.', 90],
    ],
    plate: [
      ['label', 'Paper label', 'A printed card.', 0],
      ['acrylic', 'Acrylic plate', 'Glossy black.', 55],
      ['aluminum', 'Brushed aluminum', 'Engraved metal.', 85],
    ],
  },
  museum: {
    base: [
      ['plain', 'Plain hall', 'It is a start.', 0],
      ['panelled', 'Panelled hall', 'Red walls and white mouldings.', 130],
      ['marble', 'Marble hall', 'Carved panels and a marble floor.', 220],
      ['gilded', 'Gilded hall', 'Gold carvings everywhere.', 340],
    ],
    rope: [
      ['plain', 'Plain rope', 'Keeps people back.', 0],
      ['velvet', 'Velvet rope', 'Red velvet and brass posts.', 100],
      ['royal', 'Royal rope', 'Thick crimson and gold posts.', 160],
    ],
    frame: [
      ['walnut', 'Walnut frame', 'Dark and dignified.', 0],
      ['gilt', 'Gilt frame', 'Classic gold.', 115],
      ['ornate', 'Ornate frame', 'Carved gold layers.', 190],
      ['baroque', 'Baroque frame', 'Deep, heavy, magnificent.', 280],
    ],
    surface: [
      ['fine', 'Fine canvas', 'Tight weave, white edges.', 0],
      ['linen', 'Linen', 'Natural linen sides.', 110],
      ['deep', 'Deep varnished', 'Thick, with a soft gloss.', 170],
    ],
    light: [
      ['daytime', 'Daytime', 'Light from high windows.', 0],
      ['spotlight', 'Spotlight', 'One focused beam.', 100],
      ['double', 'Double spotlight', 'Two beams cross the art.', 150],
    ],
    plate: [
      ['brass', 'Brass plate', 'Polished brass.', 0],
      ['bronze', 'Engraved bronze', 'Deep engraved letters.', 90],
      ['goldleaf', 'Gold leaf plate', 'Gilded with a carved border.', 160],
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
