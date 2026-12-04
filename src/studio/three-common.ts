import * as THREE from 'three';

/** Shared pieces for the 3D showcase modules. Units are roughly meters. */

/** The plane every painting rests on: the fridge door, the board or the wall. */
export const WALL_Z = -0.12;
export const LAYER_GAP = 0.002;

const TEXTURE_DIR = `${import.meta.env.BASE_URL}textures/`;
export const TEXTURE_FILES = {
  wallNormal: 'wall-normal.webp',
  lightFloor: 'floor-light-color.webp',
  lightFloorNormal: 'floor-light-normal.webp',
  darkFloor: 'floor-dark-color.webp',
  darkFloorNormal: 'floor-dark-normal.webp',
  wood: 'wood-color.webp',
  woodNormal: 'wood-normal.webp',
} as const;
export type TextureKey = keyof typeof TEXTURE_FILES;

const textureCache = new Map<string, Promise<THREE.Texture>>();
const loader = new THREE.TextureLoader();
const NORMAL_MARKER = 'normal';

/** Loaded file textures are shared; materials take clones so each can repeat differently. */
const SHARED = Symbol('shared');
type Shareable = THREE.Texture & { [SHARED]?: boolean };

export function loadTexture(url: string, color: boolean): Promise<THREE.Texture> {
  let texture = textureCache.get(url);
  if (!texture) {
    texture = loader.loadAsync(url).then((loaded: Shareable) => {
      loaded.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      loaded.wrapS = loaded.wrapT = THREE.RepeatWrapping;
      loaded[SHARED] = true;
      return loaded;
    });
    textureCache.set(url, texture);
  }
  return texture;
}

export function fileTexture(key: TextureKey): Promise<THREE.Texture> {
  return loadTexture(TEXTURE_DIR + TEXTURE_FILES[key], !key.toLowerCase().includes(NORMAL_MARKER));
}

/** Starts fetching every texture file, so rooms build without waiting. */
export function preloadTextureFiles(): void {
  for (const key of Object.keys(TEXTURE_FILES) as TextureKey[]) void fileTexture(key).catch(() => undefined);
}

export function repeated(texture: THREE.Texture, x: number, y = x): THREE.Texture {
  const copy = texture.clone();
  copy.repeat.set(x, y);
  copy.needsUpdate = true;
  return copy;
}

export function canvasTexture(canvas: HTMLCanvasElement, color: boolean, repeatX = 1, repeatY = repeatX) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  return texture;
}

/** Disposes geometry, materials and unshared textures under an object, then empties it. */
export function disposeObject(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (object instanceof THREE.Light) object.dispose();
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture && !(value as Shareable)[SHARED]) value.dispose();
      }
      material.dispose();
    }
  });
  root.clear();
}

/** A rectangular ring with bevelled edges: a frame moulding, a mat cut or a wall panel. */
export function ringGeometry(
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

export function hashSeed(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (Math.imul(31, hash) + id.charCodeAt(i)) >>> 0;
  return hash;
}

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], shadows = true) {
  const result = new THREE.Mesh(geometry, material);
  result.castShadow = shadows;
  result.receiveShadow = true;
  return result;
}

/** Nameplates hang this far below the art in the gallery. */
export const NAMEPLATE = { gapBelow: 0.07, depth: 0.008 };

/** Carved museum panels frame the art evenly on every side, so the art sits in their center. */
export const MUSEUM_PANEL = { margin: 0.12, border: 0.07, railGap: 0.04 };

/** The museum's chair rail runs under the panels; the floor drops to fit the wainscot. */
const MUSEUM_FLOOR = { wainscotMin: 0.3, baseboard: 0.16 };
export const MUSEUM_BASEBOARD = MUSEUM_FLOOR.baseboard;

export function museumRailY(layout: Layout): number {
  const { margin, border, railGap } = MUSEUM_PANEL;
  return layout.artY - layout.fitHeight / 2 - margin - border - railGap;
}

export function museumFloorY(layout: Layout): number {
  return Math.min(layout.floorY, museumRailY(layout) - MUSEUM_FLOOR.wainscotMin - MUSEUM_FLOOR.baseboard);
}

/** Room measurements that depend on the screen shape, shared by rooms and paintings. */
export interface Layout {
  /** Half the visible width and height at the plane of the art, at normal zoom. */
  halfWidth: number;
  halfHeight: number;
  /** Largest half width a painting may take at normal zoom. */
  fitHalfWidth: number;
  fitHeight: number;
  /** Distance between neighboring paintings. */
  spacing: number;
  artY: number;
  floorY: number;
}
