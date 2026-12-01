/** What each grid cell is made of. Affects rendering and sizing, not the colors chosen. */
export type GridMaterial = 'pearl' | 'fuse' | 'brick' | 'crochet';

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
/** Crochet sizes step in rows of this many stitches. */
const STITCH_STEP = 15;

export const MATERIALS: readonly MaterialInfo[] = [
  {
    id: 'pearl',
    label: 'Pearls',
    unit: 'beads',
    shortSides: [PEGBOARD, PEGBOARD * 2, PEGBOARD * 3, PEGBOARD * 4],
    defaultShortSide: PEGBOARD * 2,
    sizeNote: `Beads along the shorter side. One standard pegboard is ${PEGBOARD} beads.`,
  },
  {
    id: 'fuse',
    label: 'Fuse beads',
    unit: 'beads',
    shortSides: [PEGBOARD, PEGBOARD * 2, PEGBOARD * 3, PEGBOARD * 4],
    defaultShortSide: PEGBOARD * 2,
    sizeNote: `Beads along the shorter side. One standard pegboard is ${PEGBOARD} beads.`,
  },
  {
    id: 'brick',
    label: 'Bricks',
    unit: 'bricks',
    shortSides: [SMALL_BASEPLATE, BASEPLATE, BASEPLATE + SMALL_BASEPLATE, BASEPLATE * 2, BASEPLATE * 3],
    defaultShortSide: BASEPLATE,
    sizeNote: `1x1 bricks along the shorter side. A standard baseplate is ${BASEPLATE} studs.`,
  },
  {
    id: 'crochet',
    label: 'Crochet',
    unit: 'stitches',
    shortSides: [STITCH_STEP * 2, STITCH_STEP * 3, STITCH_STEP * 4, STITCH_STEP * 6],
    defaultShortSide: STITCH_STEP * 3,
    sizeNote: 'Stitches along the shorter side, one square per stitch.',
  },
];

export const DEFAULT_MATERIAL: GridMaterial = 'pearl';

export function materialInfo(material: GridMaterial | undefined): MaterialInfo {
  return MATERIALS.find((info) => info.id === material) ?? MATERIALS[0];
}
