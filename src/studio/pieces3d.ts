import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { beadPanel, type BeadGrid } from './beads3d';
import type { RoomId, RoomLook } from './catalog';
import {
  brushedNormalCanvas,
  grainNormalCanvas,
  ornamentNormalCanvas,
  stripesCanvas,
  weaveNormalCanvas,
  woodGrainCanvas,
} from './materials3d';
import { ANTIQUE_GOLD, GOLD } from './rooms3d';
import { PLATE_ASPECT, crayonSignedCanvas, plateCanvas, type PlateStyle, type SignatureLines } from './signature';
import { fractalNoise, seededRandom } from './textures';
import {
  LAYER_GAP,
  canvasTexture,
  disposeObject,
  fileTexture,
  hashSeed,
  mesh,
  repeated,
  ringGeometry,
  type Layout,
  NAMEPLATE,
  museumFloorY,
} from './three-common';

export interface PieceSpec {
  id: string;
  room: RoomId;
  look: RoomLook;
  url: string;
  /** Bead grid art keeps its own look: no paper grain, crumples or canvas weave. */
  pixelArt: boolean;
  /** Pixel art pieces, built in 3D instead of a flat picture. */
  beads?: BeadGrid;
  lines: SignatureLines;
  /** Radians the picture hangs crooked. */
  hang: number;
}

/** One painting in the room: a slot that slides along the wall, with a pivot that tilts when held. */
export interface Piece {
  slot: THREE.Group;
  pivot: THREE.Group;
  /** Size of the whole piece, frame included, in world units. */
  width: number;
  height: number;
  dispose(): void;
}

// Paper, for art stuck up by hand

interface PaperStyle {
  crinkle: number;
  color: number;
  grain?: [scale: number, strength: number];
  thickness: number;
}

const PAPERS: Record<string, PaperStyle> = {
  printer: { crinkle: 1, color: 0xffffff, thickness: 0 },
  sketch: { crinkle: 0.55, color: 0xfbf6ea, grain: [18, 1], thickness: 0.002 },
  cardstock: { crinkle: 0.18, color: 0xffffff, thickness: 0.006 },
  art: { crinkle: 0.08, color: 0xfaf3e3, grain: [10, 1.6], thickness: 0.01 },
};

/** Pixel art stays flat and untinted on any paper; only the sheet's thickness carries over. */
const PIXEL_ART_PAPER = (paper: PaperStyle): PaperStyle => ({
  crinkle: 0,
  color: 0xffffff,
  thickness: paper.thickness,
});

const CRUMPLE = {
  segments: 80,
  depth: 0.014,
  creases: 9,
  creaseDepth: 0.01,
  creaseWidth: 0.05,
  noiseScale: 5,
  octaves: 4,
};

/** A sheet with soft crumples and a few sharp fold lines, unique per painting. */
function crumpledGeometry(width: number, height: number, seed: number, amount: number): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(width, height, CRUMPLE.segments, CRUMPLE.segments);
  const random = seededRandom(seed);
  const creases = Array.from({ length: CRUMPLE.creases }, () => {
    const angle = random() * Math.PI;
    return {
      px: (random() - 0.5) * width,
      py: (random() - 0.5) * height,
      nx: Math.cos(angle),
      ny: Math.sin(angle),
      sign: random() < 0.5 ? -1 : 1,
      depth: CRUMPLE.creaseDepth * (0.5 + random()),
    };
  });
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    let z = (fractalNoise(x * CRUMPLE.noiseScale, y * CRUMPLE.noiseScale, seed, CRUMPLE.octaves) - 0.5) * CRUMPLE.depth;
    for (const crease of creases) {
      const distance = Math.abs((x - crease.px) * crease.nx + (y - crease.py) * crease.ny);
      z += crease.sign * crease.depth * Math.max(0, 1 - distance / CRUMPLE.creaseWidth);
    }
    position.setZ(i, z * amount);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.translate(0, 0, -geometry.boundingBox!.min.z);
  geometry.computeBoundingBox();
  return geometry;
}

function paperMaterial(map: THREE.Texture, style: PaperStyle, normal?: HTMLCanvasElement): THREE.MeshStandardMaterial {
  // Paper is matte: no clear coat or sheen, so it never looks plastic.
  const material = new THREE.MeshStandardMaterial({ map, color: style.color, roughness: 0.97, metalness: 0 });
  if (normal) material.normalMap = canvasTexture(normal, false, 3, 3);
  return material;
}

function heartShape(size: number): THREE.Shape {
  const s = size;
  const shape = new THREE.Shape();
  shape.moveTo(0, -s * 0.9);
  shape.bezierCurveTo(-s * 0.2, -s * 0.6, -s, -s * 0.2, -s, s * 0.25);
  shape.bezierCurveTo(-s, s * 0.8, -s * 0.25, s * 0.95, 0, s * 0.45);
  shape.bezierCurveTo(s * 0.25, s * 0.95, s, s * 0.8, s, s * 0.25);
  shape.bezierCurveTo(s, -s * 0.2, s * 0.2, -s * 0.6, 0, -s * 0.9);
  return shape;
}

function starShape(outer: number, inner: number, points = 5): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i <= points * 2; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  return shape;
}

function extruded(shape: THREE.Shape, depth: number, bevel: number) {
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 16,
  });
}

const PIN_COLORS = [0xe63946, 0x2f80ed, 0x27ae60, 0xf2c94c, 0x9b51e0];

/** Magnets, tape or pins, placed on the paper's front. */
function holders(room: RoomId, key: string, width: number, height: number, front: number, seed: number) {
  const items: THREE.Object3D[] = [];
  const top = height / 2;
  const glossy = (color: number) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 1 });
  const tape = (material: THREE.Material) => {
    for (const side of [-1, 1]) {
      const strip = mesh(new THREE.PlaneGeometry(0.24, 0.07), material);
      strip.position.set(side * (width / 2 - 0.03), top - 0.03, front + 0.003);
      strip.rotation.z = -side * 0.65;
      items.push(strip);
    }
  };
  const at = (object: THREE.Object3D, x: number, y: number) => {
    object.position.set(x, y, front);
    items.push(object);
  };
  const corners = (count: 2 | 4, inset = 0.035) =>
    [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ]
      .slice(0, count)
      .map(([sx, sy]) => [sx * (width / 2 - inset), sy * (height / 2 - inset)] as const);

  if (room === 'kitchen') {
    if (key === 'clear-tape') {
      tape(
        new THREE.MeshPhysicalMaterial({
          color: 0xf4fbff,
          transparent: true,
          opacity: 0.35,
          roughness: 0.15,
          clearcoat: 1,
        }),
      );
    } else if (key === 'washi') {
      const map = canvasTexture(stripesCanvas(['#ff9fb3', '#ffd666', '#9fd8c9']), true, 1, 0.3);
      tape(new THREE.MeshStandardMaterial({ map, transparent: true, opacity: 0.92, roughness: 0.8 }));
    } else if (key === 'heart') {
      const heart = mesh(extruded(heartShape(0.06), 0.02, 0.012), glossy(0xe0245e));
      at(heart, 0, top - 0.06);
    } else if (key === 'star') {
      const star = mesh(extruded(starShape(0.075, 0.032), 0.018, 0.01), new THREE.MeshStandardMaterial(GOLD));
      at(star, 0, top - 0.06);
    } else {
      const magnet = mesh(new THREE.SphereGeometry(0.06, 32, 16), glossy(0xd62839));
      magnet.scale.z = 0.45;
      at(magnet, 0, top - 0.05);
    }
    return items;
  }

  const random = seededRandom(seed);
  const pinColor = () => PIN_COLORS[Math.floor(random() * PIN_COLORS.length)];
  if (key === 'map') {
    for (const [x, y] of corners(2)) {
      const head = mesh(new THREE.SphereGeometry(0.022, 20, 12), glossy(pinColor()));
      head.position.z = 0.02;
      const group = new THREE.Group();
      group.add(head);
      at(group, x, y);
    }
  } else if (key === 'brass') {
    for (const [x, y] of corners(4)) {
      const tack = mesh(
        new THREE.SphereGeometry(0.022, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial(GOLD),
      );
      tack.rotation.x = Math.PI / 2;
      tack.scale.y = 0.35;
      at(tack, x, y);
    }
  } else if (key === 'pearl') {
    const pearl = new THREE.MeshPhysicalMaterial({
      color: 0xf6f1ea,
      roughness: 0.2,
      clearcoat: 1,
      iridescence: 0.8,
      iridescenceIOR: 1.4,
    });
    for (const [x, y] of corners(2)) {
      const head = mesh(new THREE.SphereGeometry(0.026, 24, 16), pearl);
      head.position.z = 0.022;
      const group = new THREE.Group();
      group.add(head);
      at(group, x, y);
    }
  } else {
    const material = glossy(pinColor());
    const pin = new THREE.Group();
    const profile = [
      [0, 0],
      [0.03, 0],
      [0.03, 0.008],
      [0.012, 0.014],
      [0.012, 0.03],
      [0.026, 0.038],
      [0.026, 0.046],
      [0, 0.046],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const body = mesh(new THREE.LatheGeometry(profile, 24), material);
    body.rotation.x = Math.PI / 2;
    pin.add(body);
    at(pin, 0, top - 0.05);
  }
  return items;
}

async function paperBody(spec: PieceSpec, image: HTMLCanvasElement, anisotropy: number) {
  const body = new THREE.Group();
  const long = Math.max(image.width, image.height);
  const width = image.width / long;
  const height = image.height / long;
  const paper = PAPERS[spec.look.surface ?? 'printer'] ?? PAPERS.printer;
  const style = spec.pixelArt ? PIXEL_ART_PAPER(paper) : paper;
  const seed = hashSeed(spec.id);
  if (spec.beads) {
    const panel = beadPanel(spec.beads, width, height, seed);
    body.add(panel.group);
    body.add(...holders(spec.room, spec.look.holder ?? '', width, height, panel.depth, seed));
    return { body, width, height };
  }
  const map = canvasTexture(image, true);
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = anisotropy;
  const geometry = crumpledGeometry(width, height, seed, style.crinkle);
  const sheet = mesh(geometry, paperMaterial(map, style, style.grain ? grainNormalCanvas(...style.grain) : undefined));
  sheet.position.z = style.thickness;
  body.add(sheet);
  if (style.thickness > 0) {
    const slab = mesh(
      new THREE.BoxGeometry(width, height, style.thickness),
      new THREE.MeshStandardMaterial({ color: style.color, roughness: 0.95 }),
    );
    slab.position.z = style.thickness / 2;
    body.add(slab);
  }
  const front = geometry.boundingBox!.max.z + style.thickness;
  body.add(...holders(spec.room, spec.look.holder ?? '', width, height, front, seed));
  return { body, width, height };
}

// Framed art, for the gallery and museum

type FrameFinish = 'black' | 'pine' | 'oak' | 'walnut' | 'gold' | 'antique' | 'ornate' | 'ornate-antique';

interface Ring {
  border: number;
  depth: number;
  bevel: number;
  finish: FrameFinish;
}

interface FrameStyle {
  rings: Ring[];
  /** Space between art and frame, showing a dark backing. */
  gap?: number;
}

const FRAMES: Record<string, FrameStyle> = {
  'gallery.thin-black': { rings: [{ border: 0.03, depth: 0.035, bevel: 0.004, finish: 'black' }] },
  'gallery.pine': { rings: [{ border: 0.065, depth: 0.045, bevel: 0.012, finish: 'pine' }] },
  'gallery.oak': { rings: [{ border: 0.09, depth: 0.055, bevel: 0.02, finish: 'oak' }] },
  'gallery.float': { rings: [{ border: 0.035, depth: 0.08, bevel: 0.004, finish: 'black' }], gap: 0.03 },
  'museum.walnut': { rings: [{ border: 0.1, depth: 0.065, bevel: 0.025, finish: 'walnut' }] },
  'museum.gilt': { rings: [{ border: 0.11, depth: 0.075, bevel: 0.03, finish: 'gold' }] },
  'museum.ornate': {
    rings: [
      { border: 0.03, depth: 0.1, bevel: 0.01, finish: 'antique' },
      { border: 0.1, depth: 0.085, bevel: 0.035, finish: 'ornate' },
    ],
  },
  'museum.baroque': {
    rings: [
      { border: 0.025, depth: 0.11, bevel: 0.01, finish: 'antique' },
      { border: 0.06, depth: 0.135, bevel: 0.025, finish: 'ornate' },
      { border: 0.075, depth: 0.1, bevel: 0.03, finish: 'ornate-antique' },
    ],
  },
};

async function frameMaterial(finish: FrameFinish): Promise<THREE.Material> {
  switch (finish) {
    case 'black':
      return new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4, metalness: 0.1 });
    case 'pine':
      return new THREE.MeshStandardMaterial({
        map: canvasTexture(woodGrainCanvas(0xf1d6a6, 0xcfa56e), true, 4, 4),
        roughness: 0.6,
      });
    case 'oak':
    case 'walnut': {
      const [map, normal] = await Promise.all([fileTexture('wood'), fileTexture('woodNormal')]);
      return new THREE.MeshStandardMaterial({
        color: finish === 'walnut' ? 0x8a5a3a : 0xffffff,
        map: repeated(map, 4),
        normalMap: repeated(normal, 4),
        roughness: finish === 'walnut' ? 0.4 : 0.55,
      });
    }
    case 'gold':
      return new THREE.MeshPhysicalMaterial({ ...GOLD, clearcoat: 0.4 });
    case 'antique':
      return new THREE.MeshStandardMaterial(ANTIQUE_GOLD);
    case 'ornate':
    case 'ornate-antique':
      return new THREE.MeshStandardMaterial({
        ...(finish === 'ornate' ? GOLD : ANTIQUE_GOLD),
        normalMap: canvasTexture(ornamentNormalCanvas(), false, 14, 14),
        normalScale: new THREE.Vector2(1.4, 1.4),
      });
  }
}

interface CanvasStyle {
  depth: number;
  sides: 'white' | 'wrap' | 'linen' | 'black';
  threads: number;
  varnish?: boolean;
}

const CANVASES: Record<string, CanvasStyle | undefined> = {
  'gallery.thin-canvas': { depth: 0.025, sides: 'white', threads: 70 },
  'gallery.wrap': { depth: 0.055, sides: 'wrap', threads: 70 },
  'museum.fine': { depth: 0.04, sides: 'white', threads: 110 },
  'museum.linen': { depth: 0.045, sides: 'linen', threads: 60 },
  'museum.deep': { depth: 0.08, sides: 'black', threads: 90, varnish: true },
};
const MAT = { border: 0.12, color: 0xfbf8f1 };
const EDGE_SHARE = 0.025;

/** Side faces of a stretched canvas; a gallery wrap shows the painting's own edges. */
function canvasSides(style: CanvasStyle, map: THREE.Texture): THREE.Material[] {
  if (style.sides !== 'wrap') {
    const color = style.sides === 'black' ? 0x141414 : style.sides === 'linen' ? 0xcbbd9f : 0xf3efe6;
    const side = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.9,
      normalMap: canvasTexture(weaveNormalCanvas(style.threads / 4), false),
    });
    return [side, side, side, side];
  }
  const strip = (repeatX: number, repeatY: number, offsetX: number, offsetY: number) => {
    const texture = map.clone();
    texture.repeat.set(repeatX, repeatY);
    texture.offset.set(offsetX, offsetY);
    texture.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9 });
  };
  // BoxGeometry face order: right, left, top, bottom.
  return [
    strip(EDGE_SHARE, 1, 1 - EDGE_SHARE, 0),
    strip(EDGE_SHARE, 1, 0, 0),
    strip(1, EDGE_SHARE, 0, 1 - EDGE_SHARE),
    strip(1, EDGE_SHARE, 0, 0),
  ];
}

const CANVAS_WEAVE_STRENGTH = 0.6;
const VARNISH_SHINE = 1.4;

async function framedBody(spec: PieceSpec, image: HTMLCanvasElement, anisotropy: number) {
  const body = new THREE.Group();
  const long = Math.max(image.width, image.height);
  const artW = image.width / long;
  const artH = image.height / long;
  const map = canvasTexture(image, true);
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = anisotropy;
  const frame = FRAMES[`${spec.room}.${spec.look.frame}`] ?? FRAMES['gallery.thin-black'];
  // Pixel art is never on stretched canvas: it is mounted on the mat.
  const canvasStyle = spec.beads ? undefined : CANVASES[`${spec.room}.${spec.look.surface}`];
  const gap = frame.gap ?? 0;

  let innerW: number;
  let innerH: number;
  if (canvasStyle) {
    const front = new THREE.MeshStandardMaterial({
      map,
      roughness: canvasStyle.varnish && !spec.pixelArt ? 0.45 : 0.9,
    });
    if (!spec.pixelArt) {
      front.normalMap = canvasTexture(weaveNormalCanvas(canvasStyle.threads), false, 1, 1);
      front.normalScale.setScalar(CANVAS_WEAVE_STRENGTH);
      if (canvasStyle.varnish) front.envMapIntensity = VARNISH_SHINE;
    }
    const back = new THREE.MeshStandardMaterial({ color: 0x9c8a6c, roughness: 1 });
    const box = mesh(new THREE.BoxGeometry(artW, artH, canvasStyle.depth), [
      ...canvasSides(canvasStyle, map),
      front,
      back,
    ]);
    box.position.z = canvasStyle.depth / 2 + LAYER_GAP;
    body.add(box);
    innerW = artW + gap * 2;
    innerH = artH + gap * 2;
    if (gap > 0) {
      const backing = mesh(
        new THREE.PlaneGeometry(innerW, innerH),
        new THREE.MeshStandardMaterial({ color: 0x2a2a2d, roughness: 0.9 }),
        false,
      );
      backing.position.z = LAYER_GAP / 2;
      body.add(backing);
    }
  } else {
    const matMaterial = new THREE.MeshStandardMaterial({ color: MAT.color, roughness: 0.95 });
    innerW = artW + MAT.border * 2;
    innerH = artH + MAT.border * 2;
    const backing = mesh(new THREE.PlaneGeometry(innerW, innerH), matMaterial, false);
    backing.position.z = LAYER_GAP;
    const print = spec.beads
      ? beadPanel(spec.beads, artW, artH, hashSeed(spec.id)).group
      : mesh(new THREE.PlaneGeometry(artW, artH), paperMaterial(map, PAPERS.printer), false);
    print.position.z = LAYER_GAP * 2;
    const cut = mesh(ringGeometry(innerW, innerH, artW, artH, 0.006, 0.004), matMaterial);
    cut.position.z = LAYER_GAP * 2;
    body.add(backing, print, cut);
  }

  for (const ring of frame.rings) {
    const outerW = innerW + ring.border * 2;
    const outerH = innerH + ring.border * 2;
    const moulding = mesh(
      ringGeometry(outerW, outerH, innerW, innerH, ring.depth, ring.bevel),
      await frameMaterial(ring.finish),
    );
    body.add(moulding);
    innerW = outerW;
    innerH = outerH;
  }
  return { body, width: innerW, height: innerH };
}

interface PlateLook {
  style: PlateStyle;
  material: THREE.MeshStandardMaterialParameters & { clearcoat?: number };
  brushed?: boolean;
  border?: boolean;
  width: number;
}

const PLATES: Record<string, PlateLook> = {
  'gallery.label': {
    style: { background: '#fbfaf6', ink: '#222222', engraved: false },
    material: { color: 0xffffff, roughness: 0.85 },
    width: 0.32,
  },
  'gallery.acrylic': {
    style: { background: '#101013', ink: '#f2f2f2', engraved: false },
    material: { color: 0xffffff, roughness: 0.1, clearcoat: 1 },
    width: 0.34,
  },
  'gallery.aluminum': {
    style: { background: '#ffffff', ink: '#2b2f33', engraved: true },
    material: { color: 0xc7ccd1, metalness: 0.9, roughness: 0.35 },
    brushed: true,
    width: 0.36,
  },
  'museum.brass': {
    style: { background: '#ffffff', ink: '#3a2a10', engraved: true },
    material: { color: 0xc9a24a, metalness: 1, roughness: 0.28 },
    width: 0.38,
  },
  'museum.bronze': {
    style: { background: '#ffffff', ink: '#1c0f06', engraved: true },
    material: { color: 0x9a6234, metalness: 1, roughness: 0.38 },
    width: 0.4,
  },
  'museum.goldleaf': {
    style: { background: '#ffffff', ink: '#1a1206', engraved: true },
    material: { ...GOLD },
    border: true,
    width: 0.42,
  },
};

function nameplate(spec: PieceSpec): THREE.Group | null {
  const look = PLATES[`${spec.room}.${spec.look.plate}`];
  if (!look) return null;
  const group = new THREE.Group();
  const height = look.width / PLATE_ASPECT;
  const face = canvasTexture(plateCanvas(spec.lines, look.style), true);
  face.wrapS = face.wrapT = THREE.ClampToEdgeWrapping;
  const Material = look.material.clearcoat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const plain = new Material(look.material);
  const front = new Material({ ...look.material, map: face });
  if (look.brushed) front.normalMap = canvasTexture(brushedNormalCanvas(), false, 2, 1);
  const plate = mesh(new RoundedBoxGeometry(look.width, height, NAMEPLATE.depth, 2, 0.003), plain);
  const faceMesh = mesh(new THREE.PlaneGeometry(look.width - 0.006, height - 0.006), front, false);
  faceMesh.position.z = NAMEPLATE.depth / 2 + LAYER_GAP / 2;
  group.add(plate, faceMesh);
  if (look.border) {
    const border = mesh(
      ringGeometry(look.width + 0.04, height + 0.04, look.width, height, NAMEPLATE.depth * 2, 0.006),
      new THREE.MeshStandardMaterial({ ...GOLD, normalMap: canvasTexture(ornamentNormalCanvas(), false, 3, 3) }),
    );
    border.position.z = -NAMEPLATE.depth / 2;
    group.add(border);
  }
  const borderSize = look.border ? 0.04 : 0;
  group.userData.height = height + borderSize;
  group.userData.width = look.width + borderSize;
  return group;
}

/** A small reading stand on the museum floor, in front of the art and behind the rope. */
const STAND = {
  z: 0.45,
  /** The plate's center sits this far below the bottom of the tallest art, whatever the floor height. */
  belowArt: 0.12,
  /** Leans the plate back so it faces up toward the viewer. */
  tilt: 0.6,
  postRadius: 0.018,
  /** The post stops short of the plate and sits behind it, so it never shows through. */
  postGap: 0.02,
  postBack: 0.012,
  baseRadius: 0.08,
  baseHeight: 0.025,
  backingMargin: 0.025,
  backingDepth: 0.02,
  material: { color: 0x2b2420, metalness: 0.6, roughness: 0.45 },
};

function onStand(plate: THREE.Group, layout: Layout): THREE.Group {
  const stand = new THREE.Group();
  const material = new THREE.MeshStandardMaterial(STAND.material);
  const floorY = museumFloorY(layout) - layout.artY;
  const headY = -layout.fitHeight / 2 - STAND.belowArt;
  const postHeight = headY - floorY - STAND.baseHeight - STAND.postGap;
  const post = mesh(new THREE.CylinderGeometry(STAND.postRadius, STAND.postRadius, postHeight, 12), material);
  post.position.set(0, floorY + STAND.baseHeight + postHeight / 2, -STAND.postBack);
  const base = mesh(
    new THREE.CylinderGeometry(STAND.baseRadius * 0.8, STAND.baseRadius, STAND.baseHeight, 24),
    material,
  );
  base.position.y = floorY + STAND.baseHeight / 2;

  const head = new THREE.Group();
  head.position.y = headY;
  head.rotation.x = -STAND.tilt;
  const backing = mesh(
    new RoundedBoxGeometry(
      (plate.userData.width as number) + STAND.backingMargin * 2,
      (plate.userData.height as number) + STAND.backingMargin * 2,
      STAND.backingDepth,
      2,
      0.006,
    ),
    material,
  );
  backing.position.z = -STAND.backingDepth / 2;
  plate.position.set(0, 0, NAMEPLATE.depth / 2);
  head.add(backing, plate);

  stand.add(post, base, head);
  stand.position.z = STAND.z;
  return stand;
}

/** Builds one painting for the current room, scaled to fit the screen at normal zoom. */
export async function buildPiece(spec: PieceSpec, layout: Layout, anisotropy: number): Promise<Piece> {
  const crayon = spec.room === 'kitchen' || spec.room === 'corkboard';
  const image = await crayonSignedCanvas(spec.url, spec.id, crayon ? spec.lines : null);
  const { body, width, height } = crayon
    ? await paperBody(spec, image, anisotropy)
    : await framedBody(spec, image, anisotropy);
  const scale = Math.min((layout.fitHalfWidth * 2) / width, layout.fitHeight / height);
  body.scale.setScalar(scale);

  const pivot = new THREE.Group();
  pivot.rotation.z = spec.hang;
  pivot.add(body);
  const slot = new THREE.Group();
  slot.add(pivot);

  const plate = crayon ? null : nameplate(spec);
  if (plate && spec.room === 'museum') {
    slot.add(onStand(plate, layout));
  } else if (plate) {
    plate.position.set(0, -(height * scale) / 2 - NAMEPLATE.gapBelow - plate.userData.height / 2, NAMEPLATE.depth / 2);
    slot.add(plate);
  }
  return {
    slot,
    pivot,
    width: width * scale,
    height: height * scale,
    dispose: () => disposeObject(slot),
  };
}
