import type { PuzzleOptions } from './config';
import type { SourceImage } from './image';
import type { Puzzle } from './pipeline';
import type { BuildRequest, BuildResponse } from './protocol';

export interface BuildResult {
  puzzle: Puzzle;
  elapsedMs: number;
}

interface PendingBuild {
  resolve(result: BuildResult): void;
  reject(error: Error): void;
}

/** Runs puzzle generation off the main thread. */
export class PuzzleEngine {
  private readonly worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private readonly pending = new Map<number, PendingBuild>();
  private nextId = 0;

  constructor() {
    this.worker.addEventListener('message', (event: MessageEvent<BuildResponse>) => {
      const response = event.data;
      const pending = this.pending.get(response.id);
      if (!pending) return;
      this.pending.delete(response.id);
      if (response.ok) pending.resolve({ puzzle: response.puzzle, elapsedMs: response.elapsedMs });
      else pending.reject(new Error(response.error));
    });
  }

  build(source: SourceImage, options: PuzzleOptions): Promise<BuildResult> {
    const id = ++this.nextId;
    const rgba = source.rgba.slice();
    const request: BuildRequest = { id, rgba, width: source.width, height: source.height, options };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage(request, [rgba.buffer]);
    });
  }

  dispose(): void {
    this.worker.terminate();
    for (const pending of this.pending.values()) pending.reject(new Error('Engine disposed'));
    this.pending.clear();
  }
}
