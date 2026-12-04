import { PLATE_ASPECT } from './signature';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { RoomId, RoomLook } from './catalog';
import {
  brickCanvas,
  brickNormalCanvas,
  brushedNormalCanvas,
  checkerCanvas,
  concreteCanvas,
  corkCanvas,
  corkNormalCanvas,
  damaskCanvas,
  marbleCanvas,
  ornamentNormalCanvas,
  woodGrainCanvas,
} from './materials3d';
import {
  LAYER_GAP,
  WALL_Z,
  canvasTexture,
  fileTexture,
  mesh,
  repeated,
  ringGeometry,
  type Layout,
  type TextureKey,
  NAMEPLATE,
} from './three-common';

const WALL_WIDTH = 16;
const WALL_HEIGHT = 10;
const FLOOR_DEPTH = 9;
/** Rooms repeat their wall decorations for this many paintings on each side. */
const SLOTS_EACH_SIDE = 4;
const BASEBOARD = { height: 0.12, depth: 0.03 };

export const GOLD = { color: 0xd9a93c, metalness: 1, roughness: 0.25 };
export const ANTIQUE_GOLD = { color: 0xb98a2e, metalness: 1, roughness: 0.32 };
const BRASS = { color: 0xc9a24a, metalness: 1, roughness: 0.3 };

interface Surface {
  color: number;
  map?: HTMLCanvasElement | TextureKey;
  normal?: HTMLCanvasElement | TextureKey;
  repeat: number;
  roughness: number;
  metalness?: number;
}

async function surfaceMaterial(surface: Surface, repeatY = surface.repeat): Promise<THREE.MeshStandardMaterial> {
  const material = new THREE.MeshStandardMaterial({
    color: surface.color,
    roughness: surface.roughness,
    metalness: surface.metalness ?? 0,
  });
  const resolve = async (source: HTMLCanvasElement | TextureKey, color: boolean) =>
    typeof source === 'string'
      ? repeated(await fileTexture(source), surface.repeat, repeatY)
      : canvasTexture(source, color, surface.repeat, repeatY);
  if (surface.map) material.map = await resolve(surface.map, true);
  if (surface.normal) material.normalMap = await resolve(surface.normal, false);
  return material;
}

async function addWallAndFloor(group: THREE.Group, layout: Layout, wall: Surface, floor: Surface, wallZ = WALL_Z) {
  const wallMesh = mesh(
    new THREE.PlaneGeometry(WALL_WIDTH, WALL_HEIGHT),
    await surfaceMaterial(wall, (wall.repeat * WALL_HEIGHT) / WALL_WIDTH),
    false,
  );
  wallMesh.position.set(0, layout.floorY + WALL_HEIGHT / 2, wallZ);
  const floorMaterial = await surfaceMaterial(floor, (floor.repeat * FLOOR_DEPTH) / WALL_WIDTH);
  if (floorMaterial.map) floorMaterial.map.anisotropy = 8;
  const floorMesh = mesh(new THREE.PlaneGeometry(WALL_WIDTH, FLOOR_DEPTH), floorMaterial, false);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, layout.floorY, wallZ + FLOOR_DEPTH / 2);
  group.add(wallMesh, floorMesh);
}

function addBaseboard(group: THREE.Group, layout: Layout, color: number, height = BASEBOARD.height) {
  const board = mesh(
    new THREE.BoxGeometry(WALL_WIDTH, height, BASEBOARD.depth),
    new THREE.MeshStandardMaterial({ color, roughness: 0.5 }),
    false,
  );
  board.position.set(0, layout.floorY + height / 2, WALL_Z + BASEBOARD.depth / 2);
  group.add(board);
}

function slotXs(layout: Layout): number[] {
  return Array.from({ length: SLOTS_EACH_SIDE * 2 + 1 }, (_, i) => (i - SLOTS_EACH_SIDE) * layout.spacing);
}

// Kitchen

interface KitchenTier {
  fridge: { color: number; metalness: number; roughness: number; clearcoat: number; radius: number; brushed?: boolean };
  handle: 'bar' | 'chrome' | 'long';
  cabinet: { color: number; wood?: boolean };
  floor: Surface;
  wall: number;
}

const KITCHENS: Record<string, KitchenTier> = {
  old: {
    fridge: { color: 0xeadfc4, metalness: 0, roughness: 0.6, clearcoat: 0.1, radius: 0.05 },
    handle: 'bar',
    cabinet: { color: 0xe0b98a, wood: true },
    floor: { color: 0xffffff, map: checkerCanvas('#e9dcc0', '#9c7b55'), repeat: 10, roughness: 0.6 },
    wall: 0xe8dcc0,
  },
  white: {
    fridge: { color: 0xf4f6f7, metalness: 0.05, roughness: 0.4, clearcoat: 0.7, radius: 0.09 },
    handle: 'bar',
    cabinet: { color: 0xf3f1ec },
    floor: { color: 0xffffff, map: checkerCanvas('#f7f5f0', '#2b2b2e'), repeat: 10, roughness: 0.35 },
    wall: 0xf3efe7,
  },
  retro: {
    fridge: { color: 0x9fd8c9, metalness: 0, roughness: 0.35, clearcoat: 0.9, radius: 0.22 },
    handle: 'chrome',
    cabinet: { color: 0xf6dfa0 },
    floor: { color: 0xffffff, map: checkerCanvas('#fbf4e8', '#d64545'), repeat: 10, roughness: 0.3 },
    wall: 0xfbe9dc,
  },
  steel: {
    fridge: { color: 0xc3c9cf, metalness: 0.85, roughness: 0.42, clearcoat: 0, radius: 0.04, brushed: true },
    handle: 'long',
    cabinet: { color: 0x3d4248 },
    floor: { color: 0xffffff, map: 'darkFloor', normal: 'darkFloorNormal', repeat: 4, roughness: 0.45 },
    wall: 0xe6e6e3,
  },
};

const BRUSHED = { repeat: 6, strength: 0.12 };
const FRIDGE = { height: 2.7, depth: 0.7, margin: 0.14, freezerShare: 0.8, gap: 0.012 };
const CABINET = { doorWidth: 0.55, seam: 0.012, knob: 0.025, top: 1.95 };
const CHROME = new THREE.MeshStandardMaterial({ color: 0xe4e8ec, metalness: 1, roughness: 0.15 });

async function buildKitchen(look: RoomLook, layout: Layout): Promise<THREE.Group> {
  const group = new THREE.Group();
  const tier = KITCHENS[look.base ?? 'old'] ?? KITCHENS.old;
  const backZ = WALL_Z - FRIDGE.depth;
  await addWallAndFloor(
    group,
    layout,
    { color: tier.wall, normal: 'wallNormal', repeat: 6, roughness: 0.9 },
    tier.floor,
    backZ,
  );

  const fridgeWidth = (layout.fitHalfWidth + FRIDGE.margin) * 2;
  const { fridge } = tier;
  const enamel = new THREE.MeshPhysicalMaterial({
    color: fridge.color,
    metalness: fridge.metalness,
    roughness: fridge.roughness,
    clearcoat: fridge.clearcoat,
    clearcoatRoughness: 0.25,
  });
  if (fridge.brushed) {
    // Fine, faint streaks: strong ones read as stripes on a phone screen.
    enamel.normalMap = canvasTexture(brushedNormalCanvas(), false, 1, BRUSHED.repeat);
    enamel.normalScale.setScalar(BRUSHED.strength);
  }
  const body = mesh(new RoundedBoxGeometry(fridgeWidth, FRIDGE.height, FRIDGE.depth, 5, fridge.radius), enamel);
  body.position.set(0, layout.floorY + FRIDGE.height / 2, WALL_Z - FRIDGE.depth / 2);
  group.add(body);

  const freezerY = layout.halfHeight * FRIDGE.freezerShare;
  const seamMaterial = new THREE.MeshStandardMaterial({ color: 0x6b7178, roughness: 0.7 });
  const seam = mesh(new THREE.BoxGeometry(fridgeWidth - fridge.radius, FRIDGE.gap, 0.01), seamMaterial, false);
  seam.position.set(0, freezerY, WALL_Z + LAYER_GAP);
  group.add(seam);
  group.add(...fridgeHandles(tier.handle, fridgeWidth, freezerY, layout));

  // Tall pantry cabinets either side, flush with the fridge door, where neighboring art hangs.
  const cabinetMaterial = tier.cabinet.wood
    ? await surfaceMaterial({
        color: tier.cabinet.color,
        map: 'wood',
        normal: 'woodNormal',
        repeat: 1,
        roughness: 0.55,
      })
    : new THREE.MeshStandardMaterial({ color: tier.cabinet.color, roughness: 0.5 });
  const cabinetHeight = CABINET.top - layout.floorY;
  const sideWidth = WALL_WIDTH / 2 - fridgeWidth / 2;
  for (const side of [-1, 1]) {
    const cabinet = mesh(new THREE.BoxGeometry(sideWidth, cabinetHeight, FRIDGE.depth), cabinetMaterial, false);
    cabinet.position.set(
      side * (fridgeWidth / 2 + sideWidth / 2 + LAYER_GAP),
      layout.floorY + cabinetHeight / 2,
      backZ + FRIDGE.depth / 2,
    );
    group.add(cabinet);
    for (let x = fridgeWidth / 2 + CABINET.doorWidth; x < WALL_WIDTH / 2; x += CABINET.doorWidth) {
      const line = mesh(new THREE.BoxGeometry(CABINET.seam, cabinetHeight, 0.004), seamMaterial, false);
      line.position.set(side * x, layout.floorY + cabinetHeight / 2, WALL_Z + LAYER_GAP);
      const knob = mesh(new THREE.SphereGeometry(CABINET.knob, 16, 8), CHROME);
      knob.position.set(side * (x - CABINET.knob * 3), layout.floorY + cabinetHeight * 0.55, WALL_Z + CABINET.knob);
      group.add(line, knob);
    }
  }
  return group;
}

function fridgeHandles(style: KitchenTier['handle'], width: number, freezerY: number, layout: Layout) {
  const handles: THREE.Mesh[] = [];
  const x = width / 2 - 0.12;
  const add = (w: number, h: number, px: number, py: number) => {
    const handle = mesh(new RoundedBoxGeometry(w, h, 0.05, 3, Math.min(w, h) / 2.2), CHROME);
    handle.position.set(px, py, WALL_Z + 0.05);
    handles.push(handle);
  };
  if (style === 'chrome') {
    add(0.28, 0.05, x - 0.1, freezerY + 0.18);
    add(0.28, 0.05, x - 0.1, freezerY - 0.2);
  } else if (style === 'long') {
    add(0.035, 0.6, x, freezerY + 0.4);
    add(0.035, freezerY - layout.floorY - 0.3, x, (freezerY + layout.floorY) / 2);
  } else {
    add(0.045, 0.5, x, freezerY + 0.37);
    add(0.045, 0.7, x, freezerY - 0.47);
  }
  return handles;
}

// Cork board

interface CorkTier {
  border: number;
  borderSurface: Surface;
  corners: boolean;
  wall: number;
  heightShare: number;
}

const CORKBOARDS: Record<string, CorkTier> = {
  basic: {
    border: 0.03,
    borderSurface: { color: 0xc9ced3, repeat: 1, roughness: 0.3, metalness: 0.8 },
    corners: false,
    wall: 0xdfe5dc,
    heightShare: 1.25,
  },
  pine: {
    border: 0.06,
    borderSurface: { color: 0xffffff, map: woodGrainCanvas(0xeccf9c, 0xc99c62), repeat: 2, roughness: 0.6 },
    corners: false,
    wall: 0xe8e0d0,
    heightShare: 1.3,
  },
  oak: {
    border: 0.09,
    borderSurface: { color: 0x8a6040, map: 'wood', normal: 'woodNormal', repeat: 2, roughness: 0.5 },
    corners: false,
    wall: 0xd6dde3,
    heightShare: 1.35,
  },
  grand: {
    border: 0.11,
    borderSurface: { color: 0x6b4128, map: 'wood', normal: 'woodNormal', repeat: 2, roughness: 0.4 },
    corners: true,
    wall: 0x2f4a42,
    heightShare: 1.45,
  },
};
const BOARD_DEPTH = 0.03;
const CORNER_SIZE = 0.16;

async function buildCorkboard(look: RoomLook, layout: Layout): Promise<THREE.Group> {
  const group = new THREE.Group();
  const tier = CORKBOARDS[look.base ?? 'basic'] ?? CORKBOARDS.basic;
  const wallZ = WALL_Z - BOARD_DEPTH;
  await addWallAndFloor(
    group,
    layout,
    { color: tier.wall, normal: 'wallNormal', repeat: 6, roughness: 0.92 },
    { color: 0xffffff, map: 'lightFloor', normal: 'lightFloorNormal', repeat: 4, roughness: 0.55 },
    wallZ,
  );
  addBaseboard(group, layout, 0xffffff);

  const boardWidth = layout.spacing * 2 * 2 + layout.fitHalfWidth * 2 + 0.4;
  const boardHeight = layout.fitHeight * tier.heightShare;
  const cork = await surfaceMaterial({
    color: 0xffffff,
    map: corkCanvas(),
    normal: corkNormalCanvas(),
    repeat: 1,
    roughness: 0.95,
  });
  (cork.map as THREE.Texture).repeat.set(boardWidth / 0.6, boardHeight / 0.6);
  (cork.normalMap as THREE.Texture).repeat.set(boardWidth / 0.3, boardHeight / 0.3);
  const board = mesh(new THREE.BoxGeometry(boardWidth, boardHeight, BOARD_DEPTH), cork, false);
  board.position.set(0, layout.artY, WALL_Z - BOARD_DEPTH / 2);
  group.add(board);

  const outerW = boardWidth + tier.border * 2;
  const outerH = boardHeight + tier.border * 2;
  const border = mesh(
    ringGeometry(outerW, outerH, boardWidth, boardHeight, BOARD_DEPTH + 0.02, Math.min(0.012, tier.border / 3)),
    await surfaceMaterial(tier.borderSurface),
  );
  border.position.set(0, layout.artY, WALL_Z - BOARD_DEPTH);
  group.add(border);

  if (tier.corners) {
    const brass = new THREE.MeshStandardMaterial(BRASS);
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const corner = mesh(new THREE.BoxGeometry(CORNER_SIZE, CORNER_SIZE, 0.012), brass);
        corner.position.set(
          sx * (outerW / 2 - CORNER_SIZE / 2.5),
          layout.artY + sy * (outerH / 2 - CORNER_SIZE / 2.5),
          WALL_Z + 0.025,
        );
        group.add(corner);
      }
    }
  }
  return group;
}

// Gallery

interface GalleryTier {
  wall: Surface;
  floor: Surface;
  baseboard?: number;
  track?: boolean;
}

const GALLERIES: Record<string, GalleryTier> = {
  plain: {
    wall: { color: 0xe9e8e4, normal: 'wallNormal', repeat: 6, roughness: 0.95 },
    floor: { color: 0xffffff, map: concreteCanvas(), repeat: 6, roughness: 0.8 },
  },
  painted: {
    wall: { color: 0xd9cdb8, normal: 'wallNormal', repeat: 6, roughness: 0.9 },
    floor: { color: 0xffffff, map: 'lightFloor', normal: 'lightFloorNormal', repeat: 4, roughness: 0.55 },
    baseboard: 0xffffff,
  },
  whitecube: {
    wall: { color: 0xfbfbfa, normal: 'wallNormal', repeat: 6, roughness: 0.92 },
    floor: { color: 0xffffff, map: 'lightFloor', normal: 'lightFloorNormal', repeat: 4, roughness: 0.4 },
    baseboard: 0xffffff,
    track: true,
  },
  loft: {
    wall: { color: 0xffffff, map: brickCanvas(), normal: brickNormalCanvas(), repeat: 7, roughness: 0.9 },
    floor: { color: 0xffffff, map: 'darkFloor', normal: 'darkFloorNormal', repeat: 4, roughness: 0.45 },
    baseboard: 0x1d1d1f,
    track: true,
  },
};
const TRACK = { height: 1.25, lampRadius: 0.045, lampLength: 0.16 };

async function buildGallery(look: RoomLook, layout: Layout): Promise<THREE.Group> {
  const group = new THREE.Group();
  const tier = GALLERIES[look.base ?? 'plain'] ?? GALLERIES.plain;
  await addWallAndFloor(group, layout, tier.wall, tier.floor);
  if (tier.baseboard !== undefined) addBaseboard(group, layout, tier.baseboard);
  if (tier.track) {
    const black = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4, metalness: 0.4 });
    const y = layout.halfHeight * TRACK.height;
    const rail = mesh(new THREE.BoxGeometry(WALL_WIDTH, 0.03, 0.04), black, false);
    rail.position.set(0, y, WALL_Z + 0.35);
    group.add(rail);
    for (const x of slotXs(layout)) {
      const lamp = mesh(
        new THREE.CylinderGeometry(TRACK.lampRadius, TRACK.lampRadius * 0.8, TRACK.lampLength, 16),
        black,
      );
      lamp.position.set(x, y - 0.07, WALL_Z + 0.35);
      lamp.rotation.x = -0.7;
      group.add(lamp);
    }
  }
  return group;
}

// Museum

interface MuseumTier {
  wall: Surface;
  floor: Surface;
  baseboard: number;
  /** Wainscot panels and a chair rail below the art. */
  wainscot?: number;
  /** Raised carved panels framing each painting. */
  panel?: { color: number; gold: boolean };
  cornice?: { color: number; gold: boolean };
  pilasters?: boolean;
}

const MUSEUMS: Record<string, MuseumTier> = {
  plain: {
    wall: { color: 0xd6d3cd, normal: 'wallNormal', repeat: 6, roughness: 0.95 },
    floor: { color: 0xd8d2c6, map: 'lightFloor', normal: 'lightFloorNormal', repeat: 4, roughness: 0.6 },
    baseboard: 0x9a958c,
  },
  panelled: {
    wall: { color: 0x6e1a22, normal: 'wallNormal', repeat: 6, roughness: 0.9 },
    floor: { color: 0xffffff, map: 'darkFloor', normal: 'darkFloorNormal', repeat: 4, roughness: 0.4 },
    baseboard: 0xf3efe6,
    wainscot: 0xf3efe6,
  },
  marble: {
    wall: { color: 0xefe6d6, normal: 'wallNormal', repeat: 6, roughness: 0.85 },
    floor: { color: 0xffffff, map: marbleCanvas(0xf2eee8, 0x8f8a84), repeat: 3, roughness: 0.15 },
    baseboard: 0xd9cfbf,
    panel: { color: 0xf5ede0, gold: false },
    cornice: { color: 0xf5ede0, gold: false },
  },
  gilded: {
    wall: { color: 0xffffff, map: damaskCanvas(0x1f3d33, 0x2f5a4b), repeat: 10, roughness: 0.7 },
    floor: { color: 0xffffff, map: marbleCanvas(0x2a2522, 0xc9b48a), repeat: 3, roughness: 0.12 },
    baseboard: 0x1b1714,
    wainscot: 0x1b1714,
    panel: { color: GOLD.color, gold: true },
    cornice: { color: GOLD.color, gold: true },
    pilasters: true,
  },
};
const WAINSCOT = { panelInset: 0.05, minHeight: 0.3, plateClearance: 0.05 };
const MUSEUM_BASEBOARD = 0.16;

/**
 * The chair rail runs below the tallest nameplate, and the floor drops to leave the wainscot room,
 * so trim never crosses a nameplate.
 */
function museumLayout(layout: Layout): { layout: Layout; railY: number } {
  const plateBottom = layout.artY - layout.fitHeight / 2 - NAMEPLATE.gapBelow - NAMEPLATE.maxWidth / PLATE_ASPECT;
  const railY = plateBottom - WAINSCOT.plateClearance;
  const floorY = Math.min(layout.floorY, railY - WAINSCOT.minHeight - MUSEUM_BASEBOARD);
  return { layout: { ...layout, floorY }, railY };
}
const PANEL = { margin: 0.16, border: 0.07, depth: 0.03, bevel: 0.012, railGap: 0.03 };
const CORNICE = { height: 1.32, layers: 3 };

function trimMaterial(color: number, gold: boolean): THREE.MeshStandardMaterial {
  if (!gold) return new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  return new THREE.MeshStandardMaterial({
    ...GOLD,
    normalMap: canvasTexture(ornamentNormalCanvas(), false, 6, 6),
  });
}

async function buildMuseum(look: RoomLook, screenLayout: Layout): Promise<THREE.Group> {
  const { layout, railY } = museumLayout(screenLayout);
  const group = new THREE.Group();
  const tier = MUSEUMS[look.base ?? 'plain'] ?? MUSEUMS.plain;
  await addWallAndFloor(group, layout, tier.wall, tier.floor);
  addBaseboard(group, layout, tier.baseboard, MUSEUM_BASEBOARD);
  const xs = slotXs(layout);

  if (tier.wainscot !== undefined) {
    const trim = trimMaterial(tier.wainscot, false);
    const rail = mesh(new THREE.BoxGeometry(WALL_WIDTH, 0.04, 0.035), trim, false);
    rail.position.set(0, railY, WALL_Z + 0.0175);
    group.add(rail);
    const panelH = railY - layout.floorY - MUSEUM_BASEBOARD - WAINSCOT.panelInset * 2;
    const panelW = layout.spacing / 2 - WAINSCOT.panelInset * 2;
    for (const x of xs.flatMap((center) => [center - layout.spacing / 4, center + layout.spacing / 4])) {
      const panel = mesh(ringGeometry(panelW, panelH, panelW - 0.06, panelH - 0.06, 0.015, 0.005), trim, false);
      panel.position.set(x, layout.floorY + MUSEUM_BASEBOARD + WAINSCOT.panelInset + panelH / 2, WALL_Z);
      group.add(panel);
    }
  }

  if (tier.panel) {
    const trim = trimMaterial(tier.panel.color, tier.panel.gold);
    const innerW = (layout.fitHalfWidth + PANEL.margin) * 2;
    // From just above the chair rail (clearing the nameplate) to a margin over the tallest art.
    const innerBottom = railY + PANEL.railGap + PANEL.border;
    const innerTop = layout.artY + layout.fitHeight / 2 + PANEL.margin;
    const innerH = innerTop - innerBottom;
    for (const x of xs) {
      const panel = mesh(
        ringGeometry(innerW + PANEL.border * 2, innerH + PANEL.border * 2, innerW, innerH, PANEL.depth, PANEL.bevel),
        trim,
      );
      panel.position.set(x, (innerTop + innerBottom) / 2, WALL_Z);
      group.add(panel);
    }
  }

  if (tier.cornice) {
    const trim = trimMaterial(tier.cornice.color, tier.cornice.gold);
    for (let layer = 0; layer < CORNICE.layers; layer++) {
      const depth = 0.04 + layer * 0.04;
      const strip = mesh(new THREE.BoxGeometry(WALL_WIDTH, 0.06, depth), trim, false);
      strip.position.set(0, layout.halfHeight * CORNICE.height + layer * 0.06, WALL_Z + depth / 2);
      group.add(strip);
    }
  }

  if (tier.pilasters) {
    const trim = trimMaterial(GOLD.color, true);
    const height = layout.halfHeight * CORNICE.height - layout.floorY;
    for (const x of xs) {
      const pilaster = mesh(new THREE.BoxGeometry(0.1, height, 0.05), trim, false);
      pilaster.position.set(x + layout.spacing / 2, layout.floorY + height / 2, WALL_Z + 0.025);
      group.add(pilaster);
    }
  }

  group.add(await buildRope(look.rope ?? 'plain', layout));
  return group;
}

interface RopeTier {
  rope: { color: number; radius: number; roughness: number; sheen: number };
  post: { color: number; metalness: number; roughness: number; finial: boolean };
}

const ROPES: Record<string, RopeTier> = {
  plain: {
    rope: { color: 0xc9a96e, radius: 0.012, roughness: 0.9, sheen: 0 },
    post: { color: 0x2a2a2d, metalness: 0.6, roughness: 0.4, finial: false },
  },
  velvet: {
    rope: { color: 0xa3122a, radius: 0.018, roughness: 0.8, sheen: 1 },
    post: { color: BRASS.color, metalness: 1, roughness: 0.25, finial: false },
  },
  royal: {
    rope: { color: 0x7d0a1c, radius: 0.026, roughness: 0.7, sheen: 1 },
    post: { color: GOLD.color, metalness: 1, roughness: 0.2, finial: true },
  },
};
const POST = { z: 0.95, height: 0.5, radius: 0.025, baseRadius: 0.09, sag: 0.1 };

async function buildRope(key: string, layout: Layout): Promise<THREE.Group> {
  const group = new THREE.Group();
  const tier = ROPES[key] ?? ROPES.plain;
  const postMaterial = new THREE.MeshStandardMaterial({
    color: tier.post.color,
    metalness: tier.post.metalness,
    roughness: tier.post.roughness,
  });
  const ropeMaterial = new THREE.MeshPhysicalMaterial({
    color: tier.rope.color,
    roughness: tier.rope.roughness,
    sheen: tier.rope.sheen,
    sheenColor: new THREE.Color(0xff8090),
  });
  const z = WALL_Z + POST.z;
  const topY = layout.floorY + POST.height;
  const xs = slotXs(layout).map((x) => x + layout.spacing / 2);
  for (const x of xs) {
    const post = mesh(new THREE.CylinderGeometry(POST.radius, POST.radius, POST.height, 16), postMaterial);
    post.position.set(x, layout.floorY + POST.height / 2, z);
    const base = mesh(new THREE.CylinderGeometry(POST.baseRadius * 0.7, POST.baseRadius, 0.04, 24), postMaterial);
    base.position.set(x, layout.floorY + 0.02, z);
    const top = mesh(new THREE.SphereGeometry(tier.post.finial ? 0.05 : 0.035, 20, 12), postMaterial);
    top.position.set(x, topY + 0.02, z);
    group.add(post, base, top);
  }
  for (let i = 0; i < xs.length - 1; i++) {
    const start = new THREE.Vector3(xs[i], topY - 0.02, z);
    const end = new THREE.Vector3(xs[i + 1], topY - 0.02, z);
    const middle = start
      .clone()
      .lerp(end, 0.5)
      .setY(topY - 0.02 - POST.sag);
    const curve = new THREE.QuadraticBezierCurve3(start, middle, end);
    group.add(mesh(new THREE.TubeGeometry(curve, 24, tier.rope.radius, 8), ropeMaterial));
  }
  return group;
}

const BUILDERS: Record<RoomId, (look: RoomLook, layout: Layout) => Promise<THREE.Group>> = {
  kitchen: buildKitchen,
  corkboard: buildCorkboard,
  gallery: buildGallery,
  museum: buildMuseum,
};

export function buildRoom(room: RoomId, look: RoomLook, layout: Layout): Promise<THREE.Group> {
  return BUILDERS[room](look, layout);
}

// Lighting

interface KeyLight {
  kind: 'directional' | 'spot' | 'point';
  color: number;
  intensity: number;
  position: [number, number, number];
  /** Aim offset from the art center. */
  aim?: [number, number];
  shadow?: boolean;
  angle?: number;
}

interface LightStyle {
  exposure: number;
  environment: number;
  background: number;
  hemisphere: { sky: number; ground: number; intensity: number };
  keys: KeyLight[];
  fairy?: boolean;
}

const DAY: LightStyle = {
  exposure: 1,
  environment: 0.35,
  background: 0xffffff,
  hemisphere: { sky: 0xffffff, ground: 0xe8dccb, intensity: 0.55 },
  keys: [{ kind: 'directional', color: 0xffffff, intensity: 2.6, position: [-2.6, 2.2, 1.6], shadow: true }],
};
const SPOT = (color: number, intensity: number, x = 0): KeyLight => ({
  kind: 'spot',
  color,
  intensity,
  position: [x, 2.6, 2.2],
  aim: [0, 0],
  shadow: true,
  angle: 0.2,
});

const LIGHTS: Record<string, LightStyle> = {
  'kitchen.kitchen': { ...DAY, hemisphere: { sky: 0xfff6e6, ground: 0xe8dccb, intensity: 0.6 } },
  'kitchen.night': {
    exposure: 0.95,
    environment: 0.06,
    background: 0x101425,
    hemisphere: { sky: 0x34406b, ground: 0x101018, intensity: 0.25 },
    keys: [
      { kind: 'spot', color: 0xffc98a, intensity: 14, position: [0, 1.9, 1.1], aim: [0, 0], shadow: true, angle: 0.45 },
      { kind: 'directional', color: 0x8fa6ff, intensity: 0.5, position: [3, 2, 2] },
    ],
  },
  'corkboard.room': DAY,
  'corkboard.desk': {
    exposure: 1,
    environment: 0.12,
    background: 0x2a2018,
    hemisphere: { sky: 0xfff0dc, ground: 0x2a2018, intensity: 0.2 },
    keys: [
      {
        kind: 'spot',
        color: 0xffcf8a,
        intensity: 22,
        position: [-1.1, -1, 1.3],
        aim: [0, 0.1],
        shadow: true,
        angle: 0.5,
      },
    ],
  },
  'corkboard.fairy': {
    exposure: 1,
    environment: 0.08,
    background: 0x1d160f,
    hemisphere: { sky: 0xffd9a0, ground: 0x1d160f, intensity: 0.22 },
    keys: [
      { kind: 'point', color: 0xffc070, intensity: 1.6, position: [-0.6, 0.9, 0.5] },
      { kind: 'point', color: 0xffc070, intensity: 1.6, position: [0.6, 0.9, 0.5] },
      { kind: 'directional', color: 0xffd9a0, intensity: 0.5, position: [0, 2, 3], shadow: true },
    ],
    fairy: true,
  },
  'corkboard.night': {
    exposure: 0.95,
    environment: 0.05,
    background: 0x0c1022,
    hemisphere: { sky: 0x3b4a80, ground: 0x0c1022, intensity: 0.25 },
    keys: [{ kind: 'directional', color: 0xa7c0ff, intensity: 1.4, position: [2.5, 2.4, 1.4], shadow: true }],
  },
  'gallery.daylight': DAY,
  'gallery.spotlight': {
    exposure: 1.1,
    environment: 0.18,
    background: 0x332822,
    hemisphere: { sky: 0xffffff, ground: 0x332822, intensity: 0.08 },
    keys: [SPOT(0xffe2b0, 36)],
  },
  'gallery.sunset': {
    exposure: 0.95,
    environment: 0.25,
    background: 0x5a3422,
    hemisphere: { sky: 0xffb070, ground: 0x5a3422, intensity: 0.4 },
    keys: [{ kind: 'directional', color: 0xff9a50, intensity: 2.4, position: [2.8, 0.8, 1.8], shadow: true }],
  },
  'museum.daytime': {
    ...DAY,
    hemisphere: { sky: 0xf2f6ff, ground: 0xd9d2c4, intensity: 0.6 },
    keys: [{ kind: 'directional', color: 0xf6f8ff, intensity: 2.4, position: [-0.8, 3, 1.8], shadow: true }],
  },
  'museum.spotlight': {
    exposure: 1.1,
    environment: 0.15,
    background: 0x221a16,
    hemisphere: { sky: 0xffffff, ground: 0x221a16, intensity: 0.08 },
    keys: [SPOT(0xffe2b0, 40)],
  },
  'museum.double': {
    exposure: 1.1,
    environment: 0.15,
    background: 0x221a16,
    hemisphere: { sky: 0xffffff, ground: 0x221a16, intensity: 0.08 },
    keys: [SPOT(0xffe6c0, 26, -1.3), SPOT(0xffe6c0, 26, 1.3)],
  },
};

const SHADOW_MAP_SIZE = 1024;
const SHADOW_EXTENT = 2.5;
const FAIRY = { bulbs: 14, radius: 0.018, droop: 0.06 };

export interface RoomLighting {
  group: THREE.Group;
  exposure: number;
  environment: number;
}

export function buildLights(room: RoomId, look: RoomLook, layout: Layout): RoomLighting {
  const style = LIGHTS[`${room}.${look.light}`] ?? DAY;
  const group = new THREE.Group();
  group.add(new THREE.HemisphereLight(style.hemisphere.sky, style.hemisphere.ground, style.hemisphere.intensity));
  for (const key of style.keys) {
    const light =
      key.kind === 'spot'
        ? Object.assign(new THREE.SpotLight(key.color, key.intensity), {
            angle: key.angle ?? 0.2,
            penumbra: 0.85,
            decay: 2,
          })
        : key.kind === 'point'
          ? new THREE.PointLight(key.color, key.intensity, 4, 2)
          : new THREE.DirectionalLight(key.color, key.intensity);
    const [x, y, z] = key.position;
    light.position.set(x, layout.artY + y, WALL_Z + z);
    if (light instanceof THREE.SpotLight || light instanceof THREE.DirectionalLight) {
      const [ax, ay] = key.aim ?? [0, 0];
      light.target.position.set(ax, layout.artY + ay, WALL_Z);
      group.add(light.target);
    }
    if (key.shadow) {
      light.castShadow = true;
      light.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
      light.shadow.bias = -0.0005;
      if (light instanceof THREE.DirectionalLight) {
        const cam = light.shadow.camera;
        cam.left = cam.bottom = -SHADOW_EXTENT;
        cam.right = cam.top = SHADOW_EXTENT;
        cam.updateProjectionMatrix();
      }
    }
    group.add(light);
  }
  if (style.fairy) {
    const width = layout.spacing * 3;
    const y =
      layout.artY + (layout.fitHeight * (CORKBOARDS[look.base ?? 'basic'] ?? CORKBOARDS.basic).heightShare) / 2 - 0.05;
    const bulb = new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb84d, emissiveIntensity: 2.5 });
    for (let i = 0; i <= FAIRY.bulbs; i++) {
      const t = i / FAIRY.bulbs;
      const x = (t - 0.5) * width;
      const droop = Math.sin((t * FAIRY.bulbs * Math.PI) / 3) ** 2 * FAIRY.droop;
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(FAIRY.radius, 10, 8), bulb);
      sphere.position.set(x, y - droop, WALL_Z + 0.04);
      group.add(sphere);
    }
  }
  return { group, exposure: style.exposure, environment: style.environment };
}
