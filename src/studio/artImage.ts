import { canvasToBlob, renderPuzzleCanvas } from '../render/thumbnail';
import { loadProject } from '../storage/projects';

/** Long side of a showcase picture, sharp on phones without rendering at full print size. */
const ART_SIDE = 1200;

/** Rendered pictures by project id. They stay for the session; finished art never changes. */
const artCache = new Map<string, Promise<string | null>>();

/** A finished painting as an image URL for the showcase, rendered once. */
export function finishedArtUrl(id: string): Promise<string | null> {
  let url = artCache.get(id);
  if (!url) {
    url = loadProject(id)
      .then(async (project) => {
        if (!project) return null;
        const blob = await canvasToBlob(renderPuzzleCanvas(project.data.puzzle, ART_SIDE));
        return blob ? URL.createObjectURL(blob) : null;
      })
      .catch(() => null);
    artCache.set(id, url);
  }
  return url;
}

/** Drops a picture when its painting is deleted or replaced. */
export function forgetArt(id: string): void {
  const url = artCache.get(id);
  artCache.delete(id);
  void url?.then((value) => value && URL.revokeObjectURL(value));
}
