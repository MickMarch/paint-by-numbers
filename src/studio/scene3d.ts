import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Equipped } from './catalog';
import { fractalNoise, heightToNormalCanvas, seededRandom } from './textures';

/**
 * The 3D showcase: one painting hung in a decorated room. Loaded only when My art opens.
 * Units are roughly meters; the painting's long side is one unit before fitting to the screen.
 */

const TEXTURE_DIR = `${import.meta.env.BASE_URL}textures/`;
const TEXTURE_FILES = {
  wallNormal: 'wall-normal.webp',
  lightFloor: 'floor-light-color.webp',
  lightFloorNormal: 'floor-light-normal.webp',
  darkFloor: 'floor-dark-color.webp',
  darkFloorNormal: 'floor-dark-normal.webp',
  wood: 'wood-color.webp',
  woodNormal: 'wood-normal.webp',
} as const;
type TextureKey = keyof typeof TEXTURE_FILES;

const CAMERA = { fov: 40, z: 3.4, near: 0.1, far: 30, lookY: 0 };
const MAX_PIXEL_RATIO = 2;
const WALL_Z = -0.12;
const WALL_SIZE = 14;
const FLOOR_DEPTH = 8;
/** Share of the visible area the framed painting may fill. */
const FIT = { width: 0.8, height: 0.5 };
const ART_CENTER_SHARE = 0.08;
const FLOOR_SHARE = 0.74;
/** How far the painting comes off the wall toward the viewer while held. */
const LIFT_Z = 0.45;
const MAX_TILT = THREE.MathUtils.degToRad(16);
const DRAG_TURN = 0.6;
const DRAG_ROLL = 0.15;
const ENTER_TURN = 0.8;
const ENTER_SHARE = 1.2;
/** Higher follows the finger more tightly. */
const SMOOTHING_RATE = 11;
const SETTLE_EPSILON = 0.0005;
const MS_PER_SECOND = 1000;
const MAX_FRAME_SECONDS = 0.05;
const SHADOW_MAP_SIZE = 1024;
const SHADOW_BIAS = -0.0005;
const SHADOW_RADIUS = 4;

const PAPER = {
  segments: 80,
  crinkleDepth: 0.014,
  creases: 9,
  creaseDepth: 0.01,
  creaseWidth: 0.05,
  noiseScale: 5,
  octaves: 4,
};
const SURFACE_TEXTURE_SIZE = 256;
const CANVAS_WEAVE = { repeat: 10, strength: 2.2 };
const WATERCOLOR_GRAIN = { scale: 24, strength: 1.4, octaves: 4, seed: 7 };
const TILE = { size: 256, grout: 6, repeat: 6, strength: 3 };

interface RoomStyle {
  wallColor: number;
  wallNormalRepeat: number;
  floor: 'checker' | TextureKey;
  floorNormal?: TextureKey;
  floorRepeat: number;
  floorRoughness: number;
  baseboard?: number;
  fridge?: boolean;
  tiles?: boolean;
}

const ROOMS: Record<string, RoomStyle> = {
  fridge: {
    wallColor: 0xf3ede2,
    wallNormalRepeat: 3,
    floor: 'checker',
    floorRepeat: 10,
    floorRoughness: 0.35,
    fridge: true,
    tiles: true,
  },
  gallery: {
    wallColor: 0xf4f1ea,
    wallNormalRepeat: 4,
    floor: 'lightFloor',
    floorNormal: 'lightFloorNormal',
    floorRepeat: 4,
    floorRoughness: 0.55,
    baseboard: 0xffffff,
  },
  museum: {
    wallColor: 0x6a1820,
    wallNormalRepeat: 4,
    floor: 'darkFloor',
    floorNormal: 'darkFloorNormal',
    floorRepeat: 4,
    floorRoughness: 0.4,
    baseboard: 0x2a1a14,
  },
};

const FRIDGE = {
  widthShare: 0.8,
  height: 4.2,
  depth: 0.7,
  radius: 0.09,
  color: 0xf2f4f5,
  metalness: 0.05,
  roughness: 0.45,
  clearcoat: 0.7,
  clearcoatRoughness: 0.25,
  /** The freezer door line, as a share of the visible half height above center. */
  gapShare: 0.8,
  gapHeight: 0.012,
  gapColor: 0x9aa4ad,
  handle: { width: 0.045, depth: 0.05, radius: 0.02, inset: 0.12, length: 0.8, gap: 0.12, color: 0xd5dbe0 },
};

interface FrameStyle {
  mat: number;
  border: number;
  depth: number;
  bevel: number;
  material: 'wood' | 'gold' | 'black';
}

const FRAMES: Record<string, FrameStyle | undefined> = {
  wood: { mat: 0.11, border: 0.085, depth: 0.05, bevel: 0.018, material: 'wood' },
  modern: { mat: 0.17, border: 0.022, depth: 0.04, bevel: 0.004, material: 'black' },
  gold: { mat: 0.1, border: 0.12, depth: 0.07, bevel: 0.035, material: 'gold' },
};
/** Glass flattens framed paper, so it keeps only some of its crumples. */
const FRAMED_CRINKLE = 0.3;
const LAYER_GAP = 0.002;
const MAT = { color: 0xfbf8f1, cutDepth: 0.006, cutBevel: 0.004, roughness: 0.95 };
const MAGNET = { radius: 0.06, flatten: 0.45, color: 0xd62839, offset: 0.02 };
const TAPE = { width: 0.24, height: 0.07, color: 0xffd666, opacity: 0.82, angle: 0.65, inset: 0.03 };
const BASEBOARD = { height: 0.12, depth: 0.03 };

interface LightStyle {
  exposure: number;
  environment: number;
  hemisphere: { sky: number; ground: number; intensity: number };
  key: { kind: 'directional' | 'spot'; color: number; intensity: number; position: [number, number, number] };
}

const LIGHTS: Record<string, LightStyle> = {
  daylight: {
    exposure: 1,
    environment: 0.35,
    hemisphere: { sky: 0xffffff, ground: 0xe8dccb, intensity: 0.55 },
    key: { kind: 'directional', color: 0xffffff, intensity: 2.6, position: [-2.6, 2.2, 1.6] },
  },
  spotlight: {
    exposure: 1.1,
    environment: 0.18,
    hemisphere: { sky: 0xffffff, ground: 0x332822, intensity: 0.08 },
    key: { kind: 'spot', color: 0xffe2b0, intensity: 36, position: [0, 2.6, 2.2] },
  },
  evening: {
    exposure: 0.95,
    environment: 0.3,
    hemisphere: { sky: 0xffc48a, ground: 0x5a3422, intensity: 0.45 },
    key: { kind: 'directional', color: 0xffa860, intensity: 2, position: [2.2, 1.2, 2.6] },
  },
};
const SPOT = { angle: 0.2, penumbra: 0.85, decay: 2 };
const SHADOW_EXTENT = 2.5;

/** Paper finishes: how rough it is and how much rainbow shine catches the light. */
const PAPERS: Record<string, { roughness: number; iridescence: number; clearcoat: number }> = {
  crinkled: { roughness: 0.75, iridescence: 0.35, clearcoat: 0.15 },
  smooth: { roughness: 0.45, iridescence: 0.45, clearcoat: 0.4 },
  canvas: { roughness: 0.9, iridescence: 0.2, clearcoat: 0 },
  watercolor: { roughness: 0.95, iridescence: 0.2, clearcoat: 0 },
};
const IRIDESCENCE_IOR = 1.6;
const IRIDESCENCE_THICKNESS = { minimum: 120, maximum: 420 };
const DEFAULT_PAPER = 'smooth';
const DEFAULT_ROOM = 'fridge';
const DEFAULT_LIGHT = 'daylight';

export interface ArtRequest {
  id: string;
  url: string;
  /** Radians the picture hangs crooked. */
  hang: number;
  /** Which side it slides in from, or null to appear in place. */
  enterFrom: 1 | -1 | null;
}

export interface Pose {
  /** Pointer position across the stage, -1 to 1. */
  x: number;
  y: number;
  /** Horizontal drag as a share of the stage width. */
  drag: number;
  held: boolean;
}

export interface ShowcaseScene {
  setDecor(equipped: Equipped): Promise<void>;
  setArt(art: ArtRequest | null): Promise<void>;
  setPose(pose: Pose): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

const textureCache = new Map<string, Promise<THREE.Texture>>();
const loader = new THREE.TextureLoader();

function loadTexture(url: string, color: boolean): Promise<THREE.Texture> {
  let texture = textureCache.get(url);
  if (!texture) {
    texture = loader.loadAsync(url).then((loaded) => {
      loaded.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      loaded.wrapS = loaded.wrapT = THREE.RepeatWrapping;
      return loaded;
    });
    textureCache.set(url, texture);
  }
  return texture;
}

function roomTexture(key: TextureKey): Promise<THREE.Texture> {
  return loadTexture(TEXTURE_DIR + TEXTURE_FILES[key], !key.toLowerCase().includes('normal'));
}

function texturesFor(equipped: Equipped): TextureKey[] {
  const room = ROOMS[equipped.room] ?? ROOMS[DEFAULT_ROOM];
  const keys: TextureKey[] = ['wallNormal'];
  if (room.floor !== 'checker') keys.push(room.floor);
  if (room.floorNormal) keys.push(room.floorNormal);
  if (FRAMES[equipped.frame]?.material === 'wood') keys.push('wood', 'woodNormal');
  return keys;
}

/** Starts fetching the textures a decoration needs, so opening the showcase is quick. */
export function preloadDecor(equipped: Equipped): void {
  for (const key of texturesFor(equipped)) void roomTexture(key).catch(() => undefined);
}

function repeated(texture: THREE.Texture, x: number, y = x): THREE.Texture {
  const copy = texture.clone();
  copy.repeat.set(x, y);
  copy.needsUpdate = true;
  return copy;
}

function canvasTexture(canvas: HTMLCanvasElement, color: boolean, repeat = 1): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  return texture;
}

function checkerCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TILE.size;
  const ctx = canvas.getContext('2d')!;
  const half = TILE.size / 2;
  ctx.fillStyle = '#f7f3ea';
  ctx.fillRect(0, 0, TILE.size, TILE.size);
  ctx.fillStyle = '#d9cfbd';
  ctx.fillRect(0, 0, half, half);
  ctx.fillRect(half, half, half, half);
  return canvas;
}

/** Square kitchen tiles with grout lines, as a bump map. */
function tileNormalCanvas(): HTMLCanvasElement {
  return heightToNormalCanvas(TILE.size, TILE.strength, (x, y) => {
    const gx = x % TILE.size;
    const gy = y % TILE.size;
    const edge = Math.min(gx, gy, TILE.size - gx, TILE.size - gy);
    return edge < TILE.grout ? 0 : 1;
  });
}

function weaveNormalCanvas(): HTMLCanvasElement {
  const period = SURFACE_TEXTURE_SIZE / CANVAS_WEAVE.repeat;
  return heightToNormalCanvas(SURFACE_TEXTURE_SIZE, CANVAS_WEAVE.strength, (x, y) => {
    const u = Math.sin((x / period) * Math.PI * 2);
    const v = Math.sin((y / period) * Math.PI * 2);
    return Math.floor(x / period + y / period) % 2 === 0 ? Math.abs(u) : Math.abs(v);
  });
}

function grainNormalCanvas(): HTMLCanvasElement {
  const { scale, strength, octaves, seed } = WATERCOLOR_GRAIN;
  return heightToNormalCanvas(SURFACE_TEXTURE_SIZE, strength, (x, y) =>
    fractalNoise(x / scale, y / scale, seed, octaves),
  );
}

function hashSeed(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (Math.imul(31, hash) + id.charCodeAt(i)) >>> 0;
  return hash;
}

/** A sheet of paper with soft crumples and a few sharp fold lines, unique per painting. */
function crinkledPaperGeometry(width: number, height: number, seed: number, amount: number): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(width, height, PAPER.segments, PAPER.segments);
  const random = seededRandom(seed);
  const creases = Array.from({ length: PAPER.creases }, () => {
    const angle = random() * Math.PI;
    return {
      px: (random() - 0.5) * width,
      py: (random() - 0.5) * height,
      nx: Math.cos(angle),
      ny: Math.sin(angle),
      sign: random() < 0.5 ? -1 : 1,
      depth: PAPER.creaseDepth * (0.5 + random()),
    };
  });
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    let z = (fractalNoise(x * PAPER.noiseScale, y * PAPER.noiseScale, seed, PAPER.octaves) - 0.5) * PAPER.crinkleDepth;
    for (const crease of creases) {
      const distance = Math.abs((x - crease.px) * crease.nx + (y - crease.py) * crease.ny);
      z += crease.sign * crease.depth * Math.max(0, 1 - distance / PAPER.creaseWidth);
    }
    position.setZ(i, z * amount);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A rectangular ring with bevelled edges: the moulding of a frame or the cut of a mat. */
function ringGeometry(
  outerW: number,
  outerH: number,
  innerW: number,
  innerH: number,
  depth: number,
  bevel: number,
): THREE.ExtrudeGeometry {
  const rect = (w: number, h: number, path: THREE.Path) => {
    path.moveTo(-w / 2, -h / 2);
    path.lineTo(w / 2, -h / 2);
    path.lineTo(w / 2, h / 2);
    path.lineTo(-w / 2, h / 2);
    path.lineTo(-w / 2, -h / 2);
    return path;
  };
  const shape = rect(outerW - bevel * 2, outerH - bevel * 2, new THREE.Shape()) as THREE.Shape;
  shape.holes.push(rect(innerW + bevel * 2, innerH + bevel * 2, new THREE.Path()));
  return new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(depth - bevel * 2, 0.001),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 1,
  });
}

interface Smoothed {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
}

export async function createShowcaseScene(canvas: HTMLCanvasElement): Promise<ShowcaseScene> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment;

  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
  camera.position.set(0, 0, CAMERA.z);

  const roomGroup = new THREE.Group();
  const lightGroup = new THREE.Group();
  const artPivot = new THREE.Group();
  const artGroup = new THREE.Group();
  artPivot.add(artGroup);
  scene.add(roomGroup, lightGroup, artPivot);

  let equipped: Equipped | null = null;
  let art: ArtRequest | null = null;
  let artTexture: THREE.Texture | null = null;
  let view = { halfWidth: 1, halfHeight: 1 };
  let artSize = { width: 1, height: 1 };
  let pose: Pose = { x: 0, y: 0, drag: 0, held: false };
  const smoothed: Smoothed = { x: 0, y: 0, z: WALL_Z, rotX: 0, rotY: 0, rotZ: 0 };
  /** Depth of the artwork behind its front, before scaling, so its back rests on the wall. */
  let backDepth = 0;
  let frameId = 0;
  let lastTime = 0;
  let disposed = false;

  const disposeGroup = (group: THREE.Group) => {
    group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          for (const value of Object.values(material)) {
            // Shared cached textures are cloned per use, so each clone can go with its material.
            if (value instanceof THREE.Texture && !(value as { isCached?: boolean }).isCached) value.dispose();
          }
          material.dispose();
        }
      }
    });
    group.clear();
  };

  const target = (): Smoothed => {
    const centerY = view.halfHeight * ART_CENTER_SHARE;
    return {
      x: pose.drag * view.halfWidth * 2,
      y: centerY,
      z: WALL_Z + (pose.held ? LIFT_Z : 0),
      rotX: pose.held ? pose.y * MAX_TILT : 0,
      rotY: (pose.held ? pose.x * MAX_TILT : 0) + pose.drag * DRAG_TURN,
      rotZ: (art?.hang ?? 0) - pose.drag * DRAG_ROLL,
    };
  };

  const render = () => renderer.render(scene, camera);

  const tick = (time: number) => {
    frameId = 0;
    const seconds = lastTime ? Math.min((time - lastTime) / MS_PER_SECOND, MAX_FRAME_SECONDS) : 0;
    lastTime = time;
    const blend = 1 - Math.exp(-SMOOTHING_RATE * seconds);
    const goal = target();
    let moving = false;
    for (const key of Object.keys(smoothed) as (keyof Smoothed)[]) {
      smoothed[key] += (goal[key] - smoothed[key]) * blend;
      if (Math.abs(goal[key] - smoothed[key]) > SETTLE_EPSILON) moving = true;
    }
    artPivot.position.set(smoothed.x, smoothed.y, smoothed.z);
    artPivot.rotation.set(smoothed.rotX, smoothed.rotY, smoothed.rotZ);
    render();
    if (moving) frameId = requestAnimationFrame(tick);
    else lastTime = 0;
  };

  const wake = () => {
    if (!frameId && !disposed) frameId = requestAnimationFrame(tick);
  };

  const fitArt = () => {
    const frame = equipped ? FRAMES[equipped.frame] : undefined;
    const border = frame ? frame.mat + frame.border : 0;
    const outerW = artSize.width + border * 2;
    const outerH = artSize.height + border * 2;
    const scale = Math.min((view.halfWidth * 2 * FIT.width) / outerW, (view.halfHeight * 2 * FIT.height) / outerH);
    artGroup.scale.setScalar(scale);
    artGroup.position.z = -backDepth * scale + LAYER_GAP;
  };

  const buildRoom = async () => {
    if (!equipped) return;
    const style = ROOMS[equipped.room] ?? ROOMS[DEFAULT_ROOM];
    const [wallNormal, floorMap, floorNormal] = await Promise.all([
      roomTexture('wallNormal'),
      style.floor === 'checker' ? null : roomTexture(style.floor),
      style.floorNormal ? roomTexture(style.floorNormal) : null,
    ]);
    disposeGroup(roomGroup);

    const wallMaterial = new THREE.MeshStandardMaterial({ color: style.wallColor, roughness: 0.92 });
    if (style.tiles) {
      wallMaterial.normalMap = canvasTexture(tileNormalCanvas(), false, TILE.repeat * 2);
    } else {
      wallMaterial.normalMap = repeated(wallNormal, style.wallNormalRepeat);
    }
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(WALL_SIZE, WALL_SIZE), wallMaterial);
    // The fridge stands in front of the wall, with its door where other rooms have the wall.
    const wallZ = style.fridge ? WALL_Z - FRIDGE.depth : WALL_Z;
    wall.position.z = wallZ;
    wall.receiveShadow = true;
    roomGroup.add(wall);

    const floorY = -view.halfHeight * FLOOR_SHARE;
    const floorMaterial = new THREE.MeshStandardMaterial({ roughness: style.floorRoughness });
    if (floorMap) {
      floorMaterial.map = repeated(floorMap, style.floorRepeat, style.floorRepeat * (FLOOR_DEPTH / WALL_SIZE));
      floorMaterial.map.anisotropy = maxAnisotropy;
    } else {
      floorMaterial.map = canvasTexture(checkerCanvas(), true);
      floorMaterial.map.repeat.set(style.floorRepeat, style.floorRepeat * (FLOOR_DEPTH / WALL_SIZE));
      floorMaterial.map.anisotropy = maxAnisotropy;
    }
    if (floorNormal)
      floorMaterial.normalMap = repeated(floorNormal, style.floorRepeat, style.floorRepeat * (FLOOR_DEPTH / WALL_SIZE));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(WALL_SIZE, FLOOR_DEPTH), floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, floorY, wallZ + FLOOR_DEPTH / 2);
    floor.receiveShadow = true;
    roomGroup.add(floor);

    if (style.baseboard !== undefined) {
      const baseboard = new THREE.Mesh(
        new THREE.BoxGeometry(WALL_SIZE, BASEBOARD.height, BASEBOARD.depth),
        new THREE.MeshStandardMaterial({ color: style.baseboard, roughness: 0.5 }),
      );
      baseboard.position.set(0, floorY + BASEBOARD.height / 2, WALL_Z + BASEBOARD.depth / 2);
      baseboard.receiveShadow = true;
      roomGroup.add(baseboard);
    }

    if (style.fridge) roomGroup.add(buildFridge(floorY));
  };

  const buildFridge = (floorY: number): THREE.Group => {
    const group = new THREE.Group();
    const width = view.halfWidth * 2 * FRIDGE.widthShare;
    const enamel = new THREE.MeshPhysicalMaterial({
      color: FRIDGE.color,
      metalness: FRIDGE.metalness,
      roughness: FRIDGE.roughness,
      clearcoat: FRIDGE.clearcoat,
      clearcoatRoughness: FRIDGE.clearcoatRoughness,
    });
    const body = new THREE.Mesh(new RoundedBoxGeometry(width, FRIDGE.height, FRIDGE.depth, 4, FRIDGE.radius), enamel);
    body.position.set(0, floorY + FRIDGE.height / 2, WALL_Z - FRIDGE.depth / 2);
    body.receiveShadow = true;
    group.add(body);

    const gapY = view.halfHeight * FRIDGE.gapShare;
    const gap = new THREE.Mesh(
      new THREE.BoxGeometry(width, FRIDGE.gapHeight, 0.01),
      new THREE.MeshStandardMaterial({ color: FRIDGE.gapColor, roughness: 0.6 }),
    );
    gap.position.set(0, gapY, WALL_Z + LAYER_GAP);
    group.add(gap);

    const handleMaterial = new THREE.MeshStandardMaterial({
      color: FRIDGE.handle.color,
      metalness: 0.9,
      roughness: 0.2,
    });
    const { handle: spec } = FRIDGE;
    for (const side of [1, -1]) {
      const handle = new THREE.Mesh(
        new RoundedBoxGeometry(spec.width, spec.length, spec.depth, 3, spec.radius),
        handleMaterial,
      );
      handle.position.set(width / 2 - spec.inset, gapY + side * (spec.gap + spec.length / 2), WALL_Z + spec.depth);
      handle.castShadow = true;
      group.add(handle);
    }
    return group;
  };

  const buildLights = () => {
    if (!equipped) return;
    lightGroup.traverse((object) => object instanceof THREE.Light && object.dispose());
    lightGroup.clear();
    const style = LIGHTS[equipped.light] ?? LIGHTS[DEFAULT_LIGHT];
    renderer.toneMappingExposure = style.exposure;
    scene.environmentIntensity = style.environment;
    lightGroup.add(
      new THREE.HemisphereLight(style.hemisphere.sky, style.hemisphere.ground, style.hemisphere.intensity),
    );

    const { key } = style;
    const light =
      key.kind === 'spot'
        ? Object.assign(new THREE.SpotLight(key.color, key.intensity), SPOT)
        : new THREE.DirectionalLight(key.color, key.intensity);
    light.position.set(...key.position);
    light.target.position.set(0, view.halfHeight * ART_CENTER_SHARE, WALL_Z);
    light.castShadow = true;
    light.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    light.shadow.bias = SHADOW_BIAS;
    light.shadow.radius = SHADOW_RADIUS;
    if (light instanceof THREE.DirectionalLight) {
      const cam = light.shadow.camera;
      cam.left = cam.bottom = -SHADOW_EXTENT;
      cam.right = cam.top = SHADOW_EXTENT;
      cam.updateProjectionMatrix();
    }
    lightGroup.add(light, light.target);
  };

  const buildArt = () => {
    disposeGroup(artGroup);
    if (!equipped || !art || !artTexture) return;
    const image = artTexture.image as { width: number; height: number };
    const long = Math.max(image.width, image.height);
    artSize = { width: image.width / long, height: image.height / long };
    const { width, height } = artSize;
    const paperKind = PAPERS[equipped.paper] ? equipped.paper : DEFAULT_PAPER;
    const finish = PAPERS[paperKind];
    const seed = hashSeed(art.id);
    const frame = FRAMES[equipped.frame];

    const paperMaterial = new THREE.MeshPhysicalMaterial({
      map: artTexture,
      roughness: finish.roughness,
      clearcoat: finish.clearcoat,
      iridescence: finish.iridescence,
      iridescenceIOR: IRIDESCENCE_IOR,
      iridescenceThicknessMinimum: IRIDESCENCE_THICKNESS.minimum,
      iridescenceThicknessMaximum: IRIDESCENCE_THICKNESS.maximum,
    });
    if (paperKind === 'canvas') paperMaterial.normalMap = canvasTexture(weaveNormalCanvas(), false, 4);
    if (paperKind === 'watercolor') paperMaterial.normalMap = canvasTexture(grainNormalCanvas(), false, 2);
    const paperGeometry =
      paperKind === 'crinkled'
        ? crinkledPaperGeometry(width, height, seed, frame ? FRAMED_CRINKLE : 1)
        : new THREE.PlaneGeometry(width, height);
    // Framed paper sits just behind the mat so its crumples never poke through.
    paperGeometry.computeBoundingBox();
    const paperBox = paperGeometry.boundingBox!;
    if (frame) paperGeometry.translate(0, 0, -paperBox.max.z - LAYER_GAP);
    // Translating updates the box, so these are the final depths.
    const backZ = paperBox.min.z - LAYER_GAP;
    backDepth = frame ? backZ : paperBox.min.z;
    const paperMesh = new THREE.Mesh(paperGeometry, paperMaterial);
    paperMesh.castShadow = true;
    paperMesh.receiveShadow = true;
    artGroup.add(paperMesh);

    if (frame) {
      buildFrame(frame, width, height, backZ);
    } else if (equipped.frame === 'tape') {
      const tapeMaterial = new THREE.MeshStandardMaterial({
        color: TAPE.color,
        transparent: true,
        opacity: TAPE.opacity,
        roughness: 0.6,
      });
      for (const side of [-1, 1]) {
        const tape = new THREE.Mesh(new THREE.PlaneGeometry(TAPE.width, TAPE.height), tapeMaterial);
        tape.position.set(side * (width / 2 - TAPE.inset), height / 2 - TAPE.inset, PAPER.crinkleDepth + 0.004);
        tape.rotation.z = -side * TAPE.angle;
        tape.castShadow = true;
        artGroup.add(tape);
      }
    } else {
      const magnet = new THREE.Mesh(
        new THREE.SphereGeometry(MAGNET.radius, 32, 16),
        new THREE.MeshPhysicalMaterial({ color: MAGNET.color, roughness: 0.25, clearcoat: 1 }),
      );
      magnet.scale.z = MAGNET.flatten;
      magnet.position.set(0, height / 2 - MAGNET.offset - MAGNET.radius / 2, PAPER.crinkleDepth);
      magnet.castShadow = true;
      artGroup.add(magnet);
    }
    fitArt();
  };

  const buildFrame = (frame: FrameStyle, width: number, height: number, backZ: number) => {
    const matW = width + frame.mat * 2;
    const matH = height + frame.mat * 2;
    const matMaterial = new THREE.MeshStandardMaterial({ color: MAT.color, roughness: MAT.roughness });
    const backing = new THREE.Mesh(new THREE.PlaneGeometry(matW, matH), matMaterial);
    backing.position.z = backZ;
    backing.receiveShadow = true;
    const cut = new THREE.Mesh(ringGeometry(matW, matH, width, height, MAT.cutDepth, MAT.cutBevel), matMaterial);
    cut.receiveShadow = true;
    cut.castShadow = true;

    const outerW = matW + frame.border * 2;
    const outerH = matH + frame.border * 2;
    const moulding = new THREE.Mesh(
      ringGeometry(outerW, outerH, matW, matH, frame.depth, frame.bevel),
      frameMaterial(frame),
    );
    moulding.position.z = backZ;
    moulding.castShadow = true;
    moulding.receiveShadow = true;
    artGroup.add(backing, cut, moulding);
  };

  const frameMaterial = (frame: FrameStyle): THREE.Material => {
    if (frame.material === 'gold') {
      return new THREE.MeshPhysicalMaterial({ color: 0xd9a93c, metalness: 1, roughness: 0.22, clearcoat: 0.4 });
    }
    if (frame.material === 'black') {
      return new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.2 });
    }
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
    void Promise.all([roomTexture('wood'), roomTexture('woodNormal')]).then(([map, normal]) => {
      material.map = repeated(map, 2);
      material.normalMap = repeated(normal, 2);
      material.needsUpdate = true;
      wake();
    });
    return material;
  };

  const api: ShowcaseScene = {
    async setDecor(next) {
      const roomChanged = equipped?.room !== next.room;
      equipped = { ...next };
      if (roomChanged) await buildRoom();
      buildLights();
      buildArt();
      wake();
    },
    async setArt(next) {
      art = next;
      if (!next) {
        artTexture = null;
        buildArt();
        wake();
        return;
      }
      const texture = await loadTexture(next.url, true);
      if (art !== next || disposed) return;
      texture.anisotropy = maxAnisotropy;
      (texture as { isCached?: boolean }).isCached = true;
      artTexture = texture;
      buildArt();
      if (next.enterFrom) {
        smoothed.x = next.enterFrom * view.halfWidth * 2 * ENTER_SHARE;
        smoothed.rotY = next.enterFrom * ENTER_TURN;
        smoothed.z = WALL_Z + LIFT_Z;
      }
      wake();
    },
    setPose(next) {
      pose = next;
      wake();
    },
    resize(width, height) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const halfHeight = Math.tan(THREE.MathUtils.degToRad(CAMERA.fov / 2)) * CAMERA.z;
      const sizeChanged = Math.abs(halfHeight * camera.aspect - view.halfWidth) > SETTLE_EPSILON;
      view = { halfHeight, halfWidth: halfHeight * camera.aspect };
      if (sizeChanged && equipped) {
        void buildRoom().then(() => {
          buildLights();
          wake();
        });
      }
      fitArt();
      wake();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      disposeGroup(artGroup);
      disposeGroup(roomGroup);
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
  return api;
}
