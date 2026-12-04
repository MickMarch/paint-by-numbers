import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GridMaterial } from '../engine/materials';
import { grainNormalCanvas } from './materials3d';
import { seededRandom } from './textures';
import { canvasTexture, mesh } from './three-common';

/** A finished pixel art grid: one RGB triplet per cell, row by row. */
export interface BeadGrid {
  columns: number;
  rows: number;
  colors: Uint8Array;
  material: GridMaterial;
  board: readonly [number, number, number];
}

/** Grids with more cells than this use simpler pieces, so big boards stay smooth on phones. */
const DETAILED_CELL_LIMIT = 6000;
const RGB_CHANNELS = 3;
const CHANNEL_MAX = 255;
const QUARTER_TURN = Math.PI / 2;
const FULL_TURN = Math.PI * 2;

/** Sizes in cells. Each piece sits on the board with its back at z = 0. */
const PEARL = { radius: 0.42, squash: 0.85, segments: [14, 9], simpleSegments: [9, 6] };
const FUSE = { inner: 0.17, outer: 0.5, height: 0.42, round: 0.06, segments: 14, simpleSegments: 8 };
const BRICK = { side: 0.97, height: 0.4, studRadius: 0.3, studHeight: 0.17, studSegments: 14, simpleStudSegments: 8 };
const LATCH = { radius: 0.64, squash: 0.65, detail: 2, simpleDetail: 1, jitter: 0.08 };
const YARN_GRAIN = { scale: 24, strength: 3, repeat: 1 };

const BOARD = {
  /** Thickness in cells. */
  depth: 0.22,
  roughness: { pearl: 0.55, fuse: 0.55, brick: 0.42, latch: 1 } satisfies Record<GridMaterial, number>,
};

function pearlGeometry(detailed: boolean): THREE.BufferGeometry {
  const [width, height] = detailed ? PEARL.segments : PEARL.simpleSegments;
  const geometry = new THREE.SphereGeometry(PEARL.radius, width, height);
  geometry.scale(1, 1, PEARL.squash);
  geometry.translate(0, 0, PEARL.radius * PEARL.squash);
  return geometry;
}

/** A short tube with soft edges, like an ironed fuse bead seen from the top. */
function fuseGeometry(detailed: boolean): THREE.BufferGeometry {
  const { inner, outer, height, round } = FUSE;
  const profile = [
    [inner, 0],
    [outer - round, 0],
    [outer, round],
    [outer, height - round],
    [outer - round, height],
    [inner + round, height],
    [inner, height - round],
    [inner, 0],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const geometry = new THREE.LatheGeometry(profile, detailed ? FUSE.segments : FUSE.simpleSegments);
  geometry.rotateX(QUARTER_TURN);
  geometry.computeVertexNormals();
  return geometry;
}

/** A 1x1 brick with its stud. */
function brickGeometry(detailed: boolean): THREE.BufferGeometry {
  const body = new THREE.BoxGeometry(BRICK.side, BRICK.side, BRICK.height);
  body.translate(0, 0, BRICK.height / 2);
  const segments = detailed ? BRICK.studSegments : BRICK.simpleStudSegments;
  const stud = new THREE.CylinderGeometry(BRICK.studRadius, BRICK.studRadius, BRICK.studHeight, segments);
  stud.rotateX(QUARTER_TURN);
  stud.translate(0, 0, BRICK.height + BRICK.studHeight / 2);
  const merged = mergeGeometries([body, stud]);
  body.dispose();
  stud.dispose();
  return merged;
}

/** A fluffy knot of yarn that spills a little over its neighbors. */
function latchGeometry(detailed: boolean): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(LATCH.radius, detailed ? LATCH.detail : LATCH.simpleDetail);
  geometry.scale(1, 1, LATCH.squash);
  geometry.translate(0, 0, LATCH.radius * LATCH.squash * LATCH.squash);
  return geometry;
}

const GEOMETRIES: Record<GridMaterial, (detailed: boolean) => THREE.BufferGeometry> = {
  pearl: pearlGeometry,
  fuse: fuseGeometry,
  brick: brickGeometry,
  latch: latchGeometry,
};

function pieceMaterial(material: GridMaterial): THREE.Material {
  switch (material) {
    case 'pearl':
      return new THREE.MeshPhysicalMaterial({
        roughness: 0.2,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        iridescence: 0.25,
      });
    case 'fuse':
      return new THREE.MeshStandardMaterial({ roughness: 0.45 });
    case 'brick':
      return new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.2 });
    case 'latch':
      return new THREE.MeshPhysicalMaterial({
        roughness: 1,
        sheen: 1,
        sheenRoughness: 0.5,
        sheenColor: new THREE.Color(0x777777),
        normalMap: canvasTexture(grainNormalCanvas(YARN_GRAIN.scale, YARN_GRAIN.strength), false, YARN_GRAIN.repeat),
      });
  }
}

/** Pieces that turn freely on their peg look less machine-made with a random spin. */
const SPINS: Record<GridMaterial, boolean> = { pearl: true, fuse: true, brick: false, latch: true };

/**
 * Pixel art as real pieces on a board, width x height in world units, back at z = 0.
 * One instanced mesh holds every piece, so even large grids are a single draw call.
 */
export function beadPanel(grid: BeadGrid, width: number, height: number, seed: number) {
  const { columns, rows, colors, material } = grid;
  const cell = width / columns;
  const group = new THREE.Group();
  const boardDepth = BOARD.depth * cell;

  const board = mesh(
    new THREE.BoxGeometry(width, height, boardDepth),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color().setRGB(...rgbFraction(grid.board), THREE.SRGBColorSpace),
      roughness: BOARD.roughness[material],
    }),
  );
  board.position.z = boardDepth / 2;
  group.add(board);

  const count = columns * rows;
  const geometry = GEOMETRIES[material](count <= DETAILED_CELL_LIMIT);
  geometry.scale(cell, cell, cell);
  geometry.computeBoundingBox();
  const pieces = new THREE.InstancedMesh(geometry, pieceMaterial(material), count);
  // Hundreds of pieces casting shadows costs more than it shows; the board shadows the wall.
  pieces.castShadow = false;
  pieces.receiveShadow = true;

  const random = seededRandom(seed);
  const spin = SPINS[material];
  const jitter = material === 'latch' ? LATCH.jitter * cell : 0;
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const unit = new THREE.Vector3(1, 1, 1);
  const axis = new THREE.Vector3(0, 0, 1);
  const color = new THREE.Color();
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const index = row * columns + column;
      position.set(
        (column + 0.5) * cell - width / 2 + (random() - 0.5) * jitter,
        height / 2 - (row + 0.5) * cell + (random() - 0.5) * jitter,
        boardDepth,
      );
      rotation.setFromAxisAngle(axis, spin ? random() * FULL_TURN : 0);
      pieces.setMatrixAt(index, matrix.compose(position, rotation, unit));
      const offset = index * RGB_CHANNELS;
      color.setRGB(...rgbFraction([colors[offset], colors[offset + 1], colors[offset + 2]]), THREE.SRGBColorSpace);
      pieces.setColorAt(index, color);
    }
  }
  pieces.instanceMatrix.needsUpdate = true;
  if (pieces.instanceColor) pieces.instanceColor.needsUpdate = true;
  pieces.computeBoundingSphere();
  group.add(pieces);

  const depth = boardDepth + geometry.boundingBox!.max.z;
  return { group, depth };
}

function rgbFraction(rgb: readonly [number, number, number]): [number, number, number] {
  return [rgb[0] / CHANNEL_MAX, rgb[1] / CHANNEL_MAX, rgb[2] / CHANNEL_MAX];
}
