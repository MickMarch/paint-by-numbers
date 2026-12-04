import type { FinishedArt } from './artImage';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { RoomId, RoomLook } from './catalog';
import { buildPiece, type Piece } from './pieces3d';
import { buildLights, buildRoom } from './rooms3d';
import type { SignatureLines } from './signature';
import { WALL_Z, disposeObject, preloadTextureFiles, type Layout } from './three-common';

/**
 * The 3D showcase: finished paintings in a row along a decorated room, the current one centered.
 * Loaded only when My art opens.
 */

const CAMERA = { fov: 40, z: 3.4, near: 0.03, far: 40 };
const MAX_PIXEL_RATIO = 2;
/** Room snapshot for the gallery card: aspect, room shown around the art, output width and quality. */
const SNAPSHOT = { aspect: 4 / 3, margin: 1.8, width: 480, type: 'image/jpeg', quality: 0.85 };
/** Share of the visible area a painting may fill at normal zoom. */
const FIT = { width: 0.8, height: 0.5 };
/** Landscape art is never wider than this many times the fitted height. */
const MAX_ASPECT = 1.5;
const ART_CENTER_SHARE = 0.08;
const FLOOR_SHARE = 0.74;
const NEIGHBOR_MARGIN = 0.06;
/** Paintings built on each side of the current one, so swipes and zooming out show them at once. */
const NEIGHBORS = 2;

export type ZoomLevel = 'out' | 'medium' | 'in';
/** Camera distance relative to normal zoom; close-up is worked out from the painting's size. */
const ZOOM_OUT_FACTOR = 1.8;
const CLOSE_FILL = { width: 0.94, height: 0.8 };
const MAX_CLOSE_SCALE = 6;

/** How far the painting comes off the wall toward the viewer while held. */
const LIFT_Z = 0.45;
const MAX_TILT = THREE.MathUtils.degToRad(16);
const DRAG_TURN = 0.6;
const DRAG_ROLL = 0.15;
/** Higher follows the finger more tightly. */
const SMOOTHING_RATE = 11;
/** A newly finished painting starts near the viewer and settles onto the wall, more slowly. */
const ARRIVAL = { rate: 2.2, z: 1.3, y: 0.25, turn: 0.5, roll: 0.3 };
const SETTLE_EPSILON = 0.0005;
const MS_PER_SECOND = 1000;
const MAX_FRAME_SECONDS = 0.05;

export interface ArtInfo {
  id: string;
  lines: SignatureLines;
  /** Radians the picture hangs crooked, when the room allows it. */
  hang: number;
  /** Bumped when the picture itself changes, such as a new board color. */
  revision: number;
}

export interface Decor {
  room: RoomId;
  look: RoomLook;
  crooked: boolean;
}

export interface Pose {
  /** Finger movement since touching down, -1 to 1 across the stage. */
  x: number;
  y: number;
  /** Horizontal drag as a share of the stage width. */
  drag: number;
  held: boolean;
}

export interface ShowcaseScene {
  setDecor(decor: Decor): Promise<void>;
  /** Resolves once the current painting is on the wall. */
  setGallery(items: ArtInfo[], index: number): Promise<void>;
  setPose(pose: Pose): void;
  setZoom(level: ZoomLevel): void;
  /** Pinch and pan in close-up: multiplies the zoom and moves by screen pixels. Returns the zoom. */
  closeUp(factor: number, dxPx: number, dyPx: number): number;
  /** Holds this painting in front of the viewer once built, until `releaseArrival`. */
  prepareArrival(id: string): void;
  /** Lets the waiting painting fly onto the wall. */
  releaseArrival(): void;
  /** A 4:3 picture of the room around the current painting, or null before it is on the wall. */
  snapshot(): Promise<Blob | null>;
  resize(width: number, height: number): void;
  dispose(): void;
}

/** Starts fetching the room texture files, so opening the showcase is quick. */
export function preloadDecor(): void {
  preloadTextureFiles();
}

interface Entry {
  key: string;
  piece: Piece | null;
  ready: Promise<void>;
  /** Smoothed pose of this painting's pivot. */
  lift: number;
  rotX: number;
  rotY: number;
  roll: number;
  /** 1 while a new painting waits in front of the viewer, easing to 0 as it hangs. */
  arrival: number;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export async function createShowcaseScene(
  canvas: HTMLCanvasElement,
  loadArt: (id: string) => Promise<FinishedArt | null>,
): Promise<ShowcaseScene> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const anisotropy = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment;

  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
  camera.position.set(0, 0, CAMERA.z);
  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(CAMERA.fov / 2));

  const roomGroup = new THREE.Group();
  const lightGroup = new THREE.Group();
  const rail = new THREE.Group();
  scene.add(roomGroup, lightGroup, rail);

  let layout: Layout | null = null;
  let cssHeight = 1;
  let decor: Decor | null = null;
  let decorKey = '';
  let roomBuild = 0;
  let items: ArtInfo[] = [];
  let index = 0;
  const entries = new Map<string, Entry>();
  let pose: Pose = { x: 0, y: 0, drag: 0, held: false };
  let zoom: ZoomLevel = 'medium';
  let close = { scale: 1, x: 0, y: 0 };
  const cameraNow: Vec3 = { x: 0, y: 0, z: CAMERA.z };
  let railNow = 0;
  let frameId = 0;
  let lastTime = 0;
  let disposed = false;
  let arrivingId: string | null = null;
  let arrivalHeld = false;

  const computeLayout = (aspect: number): Layout => {
    const halfHeight = tanHalfFov * (CAMERA.z - WALL_Z);
    const halfWidth = halfHeight * aspect;
    const fitHeight = halfHeight * 2 * FIT.height;
    const fitHalfWidth = Math.min(halfWidth * FIT.width, (fitHeight * MAX_ASPECT) / 2);
    return {
      halfWidth,
      halfHeight,
      fitHalfWidth,
      fitHeight,
      spacing: halfWidth + fitHalfWidth + NEIGHBOR_MARGIN,
      artY: halfHeight * ART_CENTER_SHARE,
      floorY: -halfHeight * FLOOR_SHARE,
    };
  };

  const current = (): Entry | undefined => (items[index] ? entries.get(items[index].id) : undefined);

  /** Distance from the wall that makes the current painting fill the screen. */
  const closeDistance = (): number => {
    const piece = current()?.piece;
    if (!piece) return CAMERA.z - WALL_Z;
    return Math.max(
      piece.width / (2 * tanHalfFov * camera.aspect * CLOSE_FILL.width),
      piece.height / (2 * tanHalfFov * CLOSE_FILL.height),
    );
  };

  const clampPan = (distance: number) => {
    const piece = current()?.piece;
    const halfH = tanHalfFov * distance;
    const halfW = halfH * camera.aspect;
    const maxX = Math.max(0, (piece?.width ?? 0) / 2 - halfW);
    const maxY = Math.max(0, (piece?.height ?? 0) / 2 - halfH);
    close.x = THREE.MathUtils.clamp(close.x, -maxX, maxX);
    close.y = THREE.MathUtils.clamp(close.y, -maxY, maxY);
  };

  const cameraGoal = (): Vec3 => {
    if (!layout) return { x: 0, y: 0, z: CAMERA.z };
    if (zoom === 'out') return { x: 0, y: 0, z: WALL_Z + (CAMERA.z - WALL_Z) * ZOOM_OUT_FACTOR };
    if (zoom === 'medium') return { x: 0, y: 0, z: CAMERA.z };
    const distance = closeDistance() / close.scale;
    return { x: close.x, y: layout.artY + close.y, z: WALL_Z + distance };
  };

  const visibleWidth = () => 2 * tanHalfFov * camera.aspect * (cameraNow.z - WALL_Z);

  const tick = (time: number) => {
    frameId = 0;
    const seconds = lastTime ? Math.min((time - lastTime) / MS_PER_SECOND, MAX_FRAME_SECONDS) : 0;
    lastTime = time;
    const blend = 1 - Math.exp(-SMOOTHING_RATE * seconds);
    const arrivalBlend = 1 - Math.exp(-ARRIVAL.rate * seconds);
    let moving = false;
    const approach = (now: number, goal: number, rate = blend) => {
      if (Math.abs(goal - now) > SETTLE_EPSILON) moving = true;
      return now + (goal - now) * rate;
    };

    const goal = cameraGoal();
    cameraNow.x = approach(cameraNow.x, goal.x);
    cameraNow.y = approach(cameraNow.y, goal.y);
    cameraNow.z = approach(cameraNow.z, goal.z);
    camera.position.set(cameraNow.x, cameraNow.y, cameraNow.z);

    const spacing = layout?.spacing ?? 1;
    railNow = approach(railNow, -index * spacing + pose.drag * visibleWidth());
    rail.position.x = railNow;

    const currentEntry = current();
    for (const entry of entries.values()) {
      const held = entry === currentEntry && pose.held;
      const drag = entry === currentEntry ? pose.drag : 0;
      entry.lift = approach(entry.lift, held ? LIFT_Z : 0);
      entry.rotX = approach(entry.rotX, held ? pose.y * MAX_TILT : 0);
      entry.rotY = approach(entry.rotY, (held ? pose.x * MAX_TILT : 0) + drag * DRAG_TURN);
      entry.roll = approach(entry.roll, -drag * DRAG_ROLL);
      if (!arrivalHeld || entry.arrival === 0) entry.arrival = approach(entry.arrival, 0, arrivalBlend);
      const pivot = entry.piece?.pivot;
      if (pivot) {
        const a = entry.arrival;
        pivot.position.set(0, a * ARRIVAL.y, entry.lift + a * ARRIVAL.z);
        pivot.rotation.set(
          entry.rotX,
          entry.rotY + a * ARRIVAL.turn,
          (pivot.userData.hang as number) + entry.roll + a * ARRIVAL.roll,
        );
      }
    }
    renderer.render(scene, camera);
    if (moving) frameId = requestAnimationFrame(tick);
    else lastTime = 0;
  };

  const wake = () => {
    if (!frameId && !disposed) frameId = requestAnimationFrame(tick);
  };

  const removeEntry = (id: string) => {
    const entry = entries.get(id);
    if (!entry) return;
    entries.delete(id);
    if (entry.piece) {
      rail.remove(entry.piece.slot);
      entry.piece.dispose();
    }
  };

  const pieceKey = (art: ArtInfo) =>
    `${decorKey}|${art.revision}|${decor?.crooked ? art.hang : 0}|${art.lines.title}|${art.lines.artist}|${art.lines.date}`;

  /** Builds the paintings near the current one and drops the rest. */
  const sync = (): Promise<void> => {
    if (!layout || !decor) return Promise.resolve();
    const wanted = new Map<string, number>();
    for (let i = Math.max(0, index - NEIGHBORS); i <= Math.min(items.length - 1, index + NEIGHBORS); i++) {
      wanted.set(items[i].id, i);
    }
    for (const [id, entry] of entries) {
      const at = wanted.get(id);
      if (at === undefined || entry.key !== pieceKey(items[at])) removeEntry(id);
    }
    const spacing = layout.spacing;
    for (const [id, at] of wanted) {
      const existing = entries.get(id);
      if (existing) {
        existing.piece?.slot.position.setX(at * spacing);
        continue;
      }
      const art = items[at];
      const key = pieceKey(art);
      const room = decor;
      const roomLayout = layout;
      const entry: Entry = {
        key,
        piece: null,
        ready: Promise.resolve(),
        lift: 0,
        rotX: 0,
        rotY: 0,
        roll: 0,
        arrival: 0,
      };
      entry.ready = loadArt(id)
        .then((finished) =>
          finished
            ? buildPiece(
                {
                  id,
                  room: room.room,
                  look: room.look,
                  url: finished.url,
                  pixelArt: finished.pixelArt,
                  beads: finished.beads,
                  lines: art.lines,
                  hang: room.crooked ? art.hang : 0,
                },
                roomLayout,
                anisotropy,
              )
            : null,
        )
        .then((piece) => {
          if (!piece) return;
          if (disposed || entries.get(id) !== entry) {
            piece.dispose();
            return;
          }
          piece.pivot.userData.hang = piece.pivot.rotation.z;
          if (id === arrivingId) entry.arrival = 1;
          const position = items.findIndex((item) => item.id === id);
          piece.slot.position.set(position * spacing, roomLayout.artY, WALL_Z);
          entry.piece = piece;
          rail.add(piece.slot);
          wake();
        })
        .catch(() => undefined);
      entries.set(id, entry);
    }
    return current()?.ready ?? Promise.resolve();
  };

  const rebuildRoom = async () => {
    if (!layout || !decor) return;
    const build = ++roomBuild;
    const room = await buildRoom(decor.room, decor.look, layout);
    if (build !== roomBuild || disposed) {
      disposeObject(room);
      return;
    }
    disposeObject(roomGroup);
    roomGroup.add(...room.children);
    disposeObject(lightGroup);
    const lights = buildLights(decor.room, decor.look, layout);
    lightGroup.add(...lights.group.children);
    renderer.toneMappingExposure = lights.exposure;
    scene.environmentIntensity = lights.environment;
    wake();
  };

  const api: ShowcaseScene = {
    async setDecor(next) {
      decor = next;
      decorKey = `${next.room}:${JSON.stringify(next.look)}:${next.crooked}`;
      await Promise.all([rebuildRoom(), sync()]);
    },
    setGallery(nextItems, nextIndex) {
      const changed = nextIndex !== index || nextItems[nextIndex]?.id !== items[index]?.id;
      items = nextItems;
      index = Math.max(0, Math.min(nextIndex, nextItems.length - 1));
      if (changed) close = { scale: 1, x: 0, y: 0 };
      const ready = sync();
      wake();
      return ready;
    },
    setPose(next) {
      pose = next;
      wake();
    },
    setZoom(level) {
      zoom = level;
      close = { scale: 1, x: 0, y: 0 };
      wake();
    },
    closeUp(factor, dxPx, dyPx) {
      if (zoom !== 'in') return 1;
      close.scale = THREE.MathUtils.clamp(close.scale * factor, 1, MAX_CLOSE_SCALE);
      const distance = closeDistance() / close.scale;
      const worldPerPx = (2 * tanHalfFov * distance) / cssHeight;
      // The art follows the finger, so the camera moves the other way.
      close.x -= dxPx * worldPerPx;
      close.y += dyPx * worldPerPx;
      clampPan(distance);
      wake();
      return close.scale;
    },
    prepareArrival(id) {
      arrivingId = id;
      arrivalHeld = true;
      const entry = entries.get(id);
      if (entry?.piece) entry.arrival = 1;
      wake();
    },
    releaseArrival() {
      arrivingId = null;
      arrivalHeld = false;
      wake();
    },
    snapshot() {
      const pivot = current()?.piece?.pivot;
      if (!pivot || disposed) return Promise.resolve(null);
      // Drawn right after rendering, so the WebGL buffer still holds the frame.
      renderer.render(scene, camera);
      const source = renderer.domElement;
      const box = new THREE.Box3().setFromObject(pivot);
      const corners = [box.min, box.max].map((corner) => corner.clone().project(camera));
      const artWidth = (Math.abs(corners[1].x - corners[0].x) / 2) * source.width;
      const artHeight = (Math.abs(corners[1].y - corners[0].y) / 2) * source.height;
      const center = box.getCenter(new THREE.Vector3()).project(camera);
      let cropHeight = Math.max(artHeight, artWidth / SNAPSHOT.aspect) * SNAPSHOT.margin;
      cropHeight = Math.min(cropHeight, source.height, source.width / SNAPSHOT.aspect);
      const cropWidth = cropHeight * SNAPSHOT.aspect;
      const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);
      const x = clamp(((center.x + 1) / 2) * source.width - cropWidth / 2, source.width - cropWidth);
      const y = clamp(((1 - center.y) / 2) * source.height - cropHeight / 2, source.height - cropHeight);
      const out = document.createElement('canvas');
      out.width = SNAPSHOT.width;
      out.height = Math.round(SNAPSHOT.width / SNAPSHOT.aspect);
      out.getContext('2d')?.drawImage(source, x, y, cropWidth, cropHeight, 0, 0, out.width, out.height);
      return new Promise((resolve) => out.toBlob(resolve, SNAPSHOT.type, SNAPSHOT.quality));
    },
    resize(width, height) {
      renderer.setSize(width, height, false);
      cssHeight = Math.max(1, height);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      const next = computeLayout(camera.aspect);
      const changed = !layout || Math.abs(next.halfWidth - layout.halfWidth) > SETTLE_EPSILON;
      layout = next;
      if (changed && decor) {
        for (const id of [...entries.keys()]) removeEntry(id);
        void rebuildRoom();
        void sync();
      }
      railNow = -index * next.spacing;
      wake();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      for (const id of [...entries.keys()]) removeEntry(id);
      disposeObject(roomGroup);
      disposeObject(lightGroup);
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
  return api;
}
