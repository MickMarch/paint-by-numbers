import { canvasToBlob, renderPuzzleCanvas } from '../render/thumbnail';
import { loadProject } from '../storage/projects';

/** Long side of a showcase picture, sharp on phones without rendering at full print size. */
const ART_SIDE = 1200;

export interface FinishedArt {
  url: string;
  /** Bead grid art, which gets its own materials instead of paper and canvas textures. */
  pixelArt: boolean;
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
        const { puzzle } = project.data;
        const blob = await canvasToBlob(renderPuzzleCanvas(puzzle, ART_SIDE));
        return blob ? { url: URL.createObjectURL(blob), pixelArt: puzzle.kind === 'beads' } : null;
      })
      .catch(() => null);
    artCache.set(id, art);
  }
  return art;
}

/** Drops a picture when its painting is deleted or replaced. */
export function forgetArt(id: string): void {
  const art = artCache.get(id);
  artCache.delete(id);
  void art?.then((value) => value && URL.revokeObjectURL(value.url));
}
