import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { NO_REGION, type BoardHandle } from '../components/boardViewProps';

/** Travel before a press on a swatch counts as picking up a piece. */
const PICK_UP_DISTANCE_PX = 10;
/** On touch the piece floats above the finger so the drop spot stays visible. */
const TOUCH_LIFT_PX = 56;
const MOUSE_POINTER = 'mouse';
const PRIMARY_BUTTON = 0;
/** The carried piece matches the board's bead size within this range. */
const MIN_PIECE_PX = 28;
const MAX_PIECE_PX = 72;

export interface CarriedPiece {
  color: number;
  /** Viewport point under the piece's center. */
  x: number;
  y: number;
  size: number;
}

/**
 * Drag a bead up from the palette and drop it on the board. Sideways swipes are left
 * to the palette's own scrolling.
 */
export function usePieceDrag(
  boardRef: RefObject<BoardHandle | null>,
  onPickUp: (color: number) => void,
  onDrop: (region: number) => void,
): { carried: CarriedPiece | null; startDrag(color: number, event: ReactPointerEvent): void } {
  const [carried, setCarried] = useState<CarriedPiece | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanupRef.current?.(), []);

  const startDrag = (color: number, event: ReactPointerEvent) => {
    if (event.button !== PRIMARY_BUTTON) return;
    cleanupRef.current?.();
    const { pointerId, clientX: startX, clientY: startY } = event;
    const lift = event.pointerType === MOUSE_POINTER ? 0 : TOUCH_LIFT_PX;
    let carrying = false;

    const pieceCenter = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY - lift });

    const handleMove = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      if (!carrying) {
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.hypot(dx, dy) < PICK_UP_DISTANCE_PX) return;
        if (-dy < Math.abs(dx)) {
          cleanup();
          return;
        }
        carrying = true;
        onPickUp(color);
      }
      e.preventDefault();
      const board = boardRef.current;
      const center = pieceCenter(e);
      board?.setDropTarget(board.regionAtClient(center.x, center.y));
      const size = Math.min(MAX_PIECE_PX, Math.max(MIN_PIECE_PX, board?.cellScreenSize() ?? 0));
      setCarried({ color, x: center.x, y: center.y, size });
    };

    const handleUp = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const board = boardRef.current;
      if (carrying && board) {
        const center = pieceCenter(e);
        const region = board.regionAtClient(center.x, center.y);
        if (region !== NO_REGION) onDrop(region);
      }
      cleanup();
    };

    const handleCancel = (e: PointerEvent) => {
      if (e.pointerId === pointerId) cleanup();
    };

    function cleanup() {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleCancel);
      boardRef.current?.setDropTarget(NO_REGION);
      setCarried(null);
      cleanupRef.current = null;
    }

    window.addEventListener('pointermove', handleMove, { passive: false });
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleCancel);
    cleanupRef.current = cleanup;
  };

  return { carried, startDrag };
}
