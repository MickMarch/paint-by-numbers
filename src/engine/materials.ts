/** What each grid cell is made of. Affects rendering and sizing, not the colors chosen. */
export type GridMaterial = "pearl" | "fuse" | "brick" | "latch";

export interface MaterialInfo {
  id: GridMaterial;
  label: string;
  /** Plural noun for one cell's piece, used in counts and messages. */
  unit: string;
  /** Selectable counts for the shorter side of the picture. */
  shortSides: readonly number[];
  defaultShortSide: number;
  /** Explains the size choices in terms of real supplies. */
  sizeNote: string;
}

const PEGBOARD = 29;
const BASEPLATE = 32;
const SMALL_BASEPLATE = 16;
/** Squares across a 12 inch rug canvas at the common 3.75 squares per inch. */
const RUG_CANVAS_FOOT = 45;
const RUG_CANVAS_SMALL = 30;

export const MATERIALS: readonly MaterialInfo[] = [
  {
    id: "pearl",
    label: "Pearls",
    unit: "beads",
    shortSides: [PEGBOARD, PEGBOARD * 2, PEGBOARD * 3, PEGBOARD * 4],
    defaultShortSide: PEGBOARD * 2,
    sizeNote: `Beads along the shorter side. One standard pegboard is ${PEGBOARD} beads.`,
  },
  {
    id: "fuse",
    label: "Fuse beads",
    unit: "beads",
    shortSides: [PEGBOARD, PEGBOARD * 2, PEGBOARD * 3, PEGBOARD * 4],
    defaultShortSide: PEGBOARD * 2,
    sizeNote: `Beads along the shorter side. One standard pegboard is ${PEGBOARD} beads.`,
  },
  {
    id: "brick",
    label: "Bricks",
    unit: "bricks",
    shortSides: [
      SMALL_BASEPLATE,
      BASEPLATE,
      BASEPLATE + SMALL_BASEPLATE,
      BASEPLATE * 2,
      BASEPLATE * 3,
    ],
    defaultShortSide: BASEPLATE,
    sizeNote: `1x1 bricks along the shorter side. A standard baseplate is ${BASEPLATE} studs.`,
  },
  {
    id: "latch",
    label: "Latch hook",
    unit: "knots",
    shortSides: [
      RUG_CANVAS_SMALL,
      RUG_CANVAS_FOOT,
      RUG_CANVAS_FOOT + RUG_CANVAS_SMALL / 2,
      RUG_CANVAS_FOOT * 2,
    ],
    defaultShortSide: RUG_CANVAS_FOOT,
    sizeNote: `Yarn knots along the shorter side. A 12 inch rug canvas is ${RUG_CANVAS_FOOT} squares.`,
  },
];

export const DEFAULT_MATERIAL: GridMaterial = "pearl";

/** Unknown or retired materials (an early crochet test) fall back to pearls. */
export function materialInfo(material: string | undefined): MaterialInfo {
  return MATERIALS.find((info) => info.id === material) ?? MATERIALS[0];
}
