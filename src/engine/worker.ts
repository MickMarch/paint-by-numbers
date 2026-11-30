import { buildPuzzle, puzzleTransferables } from './pipeline';
import type { BuildRequest, BuildResponse } from './protocol';

const scope = self as unknown as {
  addEventListener(type: 'message', listener: (event: MessageEvent<BuildRequest>) => void): void;
  postMessage(message: BuildResponse, transfer?: Transferable[]): void;
};

scope.addEventListener('message', (event) => {
  const { id, rgba, width, height, options } = event.data;
  const startedAt = performance.now();
  try {
    const puzzle = buildPuzzle(rgba, width, height, options);
    const elapsedMs = performance.now() - startedAt;
    scope.postMessage({ id, ok: true, puzzle, elapsedMs }, puzzleTransferables(puzzle));
  } catch (error) {
    scope.postMessage({ id, ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});
