import type { BoardColorId } from '../engine/boards';
import { materialInfo } from '../engine/materials';
import type { BeadPuzzle } from '../engine/pipeline';
import { asPainted } from '../engine/realistic';
import { boardRgb } from '../render/pieces';
import type { BeadGrid } from './beads3d';
import { GALLERY_THUMBNAIL_SIDE } from '../hooks/useAutosave';
import { canvasToBlob, renderPuzzleCanvas } from '../render/thumbnail';
import { loadProject, saveThumbnail, setBoardColor, type LoadedProject } from '../storage/projects';

/** Long side of a showcase picture, sharp on phones without rendering at full print size. */
const ART_SIDE = 1200;

export interface FinishedArt {
  url: string;
  /** Bead grid art, which gets its own materials instead of paper and canvas textures. */
  pixelArt: boolean;
  /** Pixel art pieces, built in 3D in the showcase. */
  beads?: BeadGrid;
}

const RGB_CHANNELS = 3;

function beadGrid(puzzle: BeadPuzzle): BeadGrid {
  const { width: columns, height: rows, regionColor, palette } = puzzle;
  const colors = new Uint8Array(columns * rows * RGB_CHANNELS);
  for (let cell = 0; cell < columns * rows; cell++) {
    const from = regionColor[cell] * RGB_CHANNELS;
    colors.set(palette.subarray(from, from + RGB_CHANNELS), cell * RGB_CHANNELS);
  }
  const material = materialInfo(puzzle.material).id;
  return { columns, rows, colors, material, board: boardRgb(material, puzzle.boardColor) };
}

/** Rendered pictures by project id. They stay for the session; finished art never changes. */
const artCache = new Map<string, Promise<FinishedArt | null>>();

/** A finished painting as an image URL for the showcase, rendered once. */
export function finishedArt(id: string): Promise<FinishedArt | null> {
  let art = artCache.get(id);
  if (!art) {
    art = loadProject(id)
      .then(async (project) => {
        if (!project) return null;
        const puzzle = asPainted(project.data.puzzle, project.progress.realistic);
        const blob = await canvasToBlob(renderPuzzleCanvas(puzzle, ART_SIDE));
        if (!blob) return null;
        const url = URL.createObjectURL(blob);
        return puzzle.kind === 'beads' ? { url, pixelArt: true, beads: beadGrid(puzzle) } : { url, pixelArt: false };
      })
      .catch(() => null);
    artCache.set(id, art);
  }
  return art;
}

/** Small finished pictures for the art grid, drawn fully painted so a stale gallery thumbnail never shows. */
const cardCache = new Map<string, Promise<string | null>>();

export function finishedCard(id: string): Promise<string | null> {
  let card = cardCache.get(id);
  if (!card) {
    card = loadProject(id)
      .then(async (project) => {
        if (!project) return null;
        const puzzle = asPainted(project.data.puzzle, project.progress.realistic);
        const blob = await canvasToBlob(renderPuzzleCanvas(puzzle, GALLERY_THUMBNAIL_SIDE));
        return blob && URL.createObjectURL(blob);
      })
      .catch(() => null);
    cardCache.set(id, card);
  }
  return card;
}

/** Drops a picture when its painting is deleted or replaced. */
export function forgetArt(id: string): void {
  const art = artCache.get(id);
  artCache.delete(id);
  void art?.then((value) => value && URL.revokeObjectURL(value.url));
  const card = cardCache.get(id);
  cardCache.delete(id);
  void card?.then((url) => url && URL.revokeObjectURL(url));
}

/** Repaints a pixel art board in a new color: saved data, gallery thumbnail and showcase picture. */
export async function changeBoardColor(id: string, color: BoardColorId): Promise<LoadedProject | null> {
  const project = await setBoardColor(id, color);
  if (!project) return null;
  forgetArt(id);
  const puzzle = asPainted(project.data.puzzle, project.progress.realistic);
  const canvas = renderPuzzleCanvas(puzzle, GALLERY_THUMBNAIL_SIDE, project.progress.filled);
  const blob = await canvasToBlob(canvas);
  if (blob) await saveThumbnail(id, blob);
  return project;
}
