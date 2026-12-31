import { useEffect, useImperativeHandle, useMemo, useRef, type CSSProperties } from 'react';
import type { BeadPuzzle } from '../engine/pipeline';
import { BeadSprites, drawBeadBoard } from '../render/beads';
import { paletteHex } from '../render/colorUtils';
import { CURSOR_PAINT, CURSOR_PAN, boardCursorVariables } from '../render/cursors';
import { ViewportController, type Point } from '../viewport/ViewportController';
import { touchSlopPx } from '../viewport/swipe';
import { NO_REGION, boardDisplayState, canPaint, isHintTarget, type BoardViewProps } from './boardViewProps';

/** Beads may be zoomed far larger than paint pixels, since one unit is a whole bead. */
const MAX_SCREEN_PX_PER_BEAD = 96;
const DEFAULT_BRUSH_HEX = '#4f46e5';

const HINT_FLIGHT_MS = 700;
const HINT_PULSE_MS = 2400;
/** Hints on realistic boards are paid for, so they stay longer. */
const MISTAKE_PULSE_MS = 6000;
const HINT_PULSE_PERIOD_MS = 600;
const HINT_STROKE_SCREEN_PX = 4;
const HINT_COLOR = '#4f46e5';
/** White edge around a mistake's outline, so it shows on any paint. */
const MISTAKE_HALO_COLOR = '#ffffff';
const MISTAKE_HALO_SCREEN_PX = 9;
const HINT_MIN_ALPHA = 0.35;
const NO_CELL = NO_REGION;
const DROP_TARGET_COLOR = '#4f46e5';
const DROP_TARGET_STROKE_PX = 3;

/** Bead grid board: tap a bead spot, or drag from a matching spot to place several. */
export function BeadView(props: BoardViewProps<BeadPuzzle>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<ViewportController | null>(null);
  const propsRef = useRef(props);
  const frameRef = useRef(0);
  const hoverRef = useRef<Point | null>(null);
  const strokeCellRef = useRef(NO_CELL);
  /** A stroke only places its starting color, even if finishing that color auto-selects the next one. */
  const strokeColorRef = useRef(NO_CELL);
  const hintRef = useRef({ cell: NO_CELL, startedAt: 0 });
  const dropTargetRef = useRef(NO_CELL);
  propsRef.current = props;

  const sprites = useMemo(() => BeadSprites.forPuzzle(props.puzzle), [props.puzzle]);
  const spritesRef = useRef(sprites);
  spritesRef.current = sprites;

  const cellAt = (imageX: number, imageY: number): number => {
    const { puzzle } = propsRef.current;
    const column = Math.floor(imageX);
    const row = Math.floor(imageY);
    if (column < 0 || row < 0 || column >= puzzle.width || row >= puzzle.height) return NO_CELL;
    return row * puzzle.width + column;
  };

  const isPlaceable = (cell: number): boolean => cell !== NO_CELL && canPaint(propsRef.current, cell);

  const updateCursor = () => {
    const container = containerRef.current;
    if (!container) return;
    const hover = hoverRef.current;
    const placeable = hover !== null && isPlaceable(cellAt(hover.x, hover.y));
    container.dataset.cursor = placeable ? CURSOR_PAINT : CURSOR_PAN;
  };

  const placeStrokeCell = (cell: number, continuing = true) => {
    const { puzzle, realistic, onRegionTap } = propsRef.current;
    if (realistic || puzzle.regionColor[cell] === strokeColorRef.current) onRegionTap(cell, continuing);
  };

  /** Visits every cell on the straight line between two cells, so fast drags skip none. */
  const placeAlong = (fromCell: number, toCell: number) => {
    const { puzzle } = propsRef.current;
    const fromColumn = fromCell % puzzle.width;
    const fromRow = Math.floor(fromCell / puzzle.width);
    const toColumn = toCell % puzzle.width;
    const toRow = Math.floor(toCell / puzzle.width);
    const steps = Math.max(Math.abs(toColumn - fromColumn), Math.abs(toRow - fromRow));
    for (let step = 1; step <= steps; step++) {
      const column = Math.round(fromColumn + ((toColumn - fromColumn) * step) / steps);
      const row = Math.round(fromRow + ((toRow - fromRow) * step) / steps);
      placeStrokeCell(row * puzzle.width + column);
    }
  };

  const draw = () => {
    frameRef.current = 0;
    const canvas = canvasRef.current;
    const controller = controllerRef.current;
    if (!canvas || !controller) return;
    const { puzzle, mode, original } = propsRef.current;
    const { width: viewWidth, height: viewHeight } = controller.viewSize;
    const dpr = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(viewWidth * dpr);
    const pixelHeight = Math.round(viewHeight * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // The backdrop comes from the stylesheet, so it follows the light or dark theme.
    ctx.clearRect(0, 0, viewWidth, viewHeight);
    const t = controller.transform;

    if (mode === 'original' && original) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(original, t.x, t.y, puzzle.width * t.scale, puzzle.height * t.scale);
      return;
    }
    ctx.imageSmoothingEnabled = true;
    const state = boardDisplayState(propsRef.current);
    drawBeadBoard(ctx, puzzle, spritesRef.current, state, t, viewWidth, viewHeight, dpr);

    const hint = hintRef.current;
    const elapsed = performance.now() - hint.startedAt;
    const pulseMs = propsRef.current.realistic ? MISTAKE_PULSE_MS : HINT_PULSE_MS;
    if (hint.cell !== NO_CELL && elapsed < pulseMs && isHintTarget(propsRef.current, hint.cell)) {
      const wave = (1 + Math.sin((elapsed / HINT_PULSE_PERIOD_MS) * Math.PI * 2)) / 2;
      ctx.globalAlpha = HINT_MIN_ALPHA + (1 - HINT_MIN_ALPHA) * wave;
      const x = t.x + (hint.cell % puzzle.width) * t.scale;
      const y = t.y + Math.floor(hint.cell / puzzle.width) * t.scale;
      if (propsRef.current.realistic) {
        ctx.lineWidth = MISTAKE_HALO_SCREEN_PX;
        ctx.strokeStyle = MISTAKE_HALO_COLOR;
        ctx.strokeRect(x, y, t.scale, t.scale);
      }
      ctx.lineWidth = HINT_STROKE_SCREEN_PX;
      ctx.strokeStyle = HINT_COLOR;
      ctx.strokeRect(x, y, t.scale, t.scale);
      ctx.globalAlpha = 1;
      scheduleDraw();
    }

    const dropTarget = dropTargetRef.current;
    if (dropTarget !== NO_CELL) {
      ctx.lineWidth = DROP_TARGET_STROKE_PX;
      ctx.strokeStyle = DROP_TARGET_COLOR;
      const x = t.x + (dropTarget % puzzle.width) * t.scale;
      const y = t.y + Math.floor(dropTarget / puzzle.width) * t.scale;
      ctx.strokeRect(x, y, t.scale, t.scale);
    }
  };

  useImperativeHandle(
    props.handleRef,
    () => ({
      regionAtClient: (clientX, clientY) => {
        const container = containerRef.current;
        const controller = controllerRef.current;
        if (!container || !controller) return NO_CELL;
        const rect = container.getBoundingClientRect();
        if (clientX < rect.left || clientY < rect.top || clientX > rect.right || clientY > rect.bottom) return NO_CELL;
        const image = controller.screenToImage(clientX - rect.left, clientY - rect.top);
        return cellAt(image.x, image.y);
      },
      cellScreenSize: () => controllerRef.current?.transform.scale ?? 0,
      setDropTarget: (cell) => {
        if (cell === dropTargetRef.current) return;
        dropTargetRef.current = cell;
        scheduleDraw();
      },
    }),
    [],
  );

  const scheduleDraw = () => {
    if (!frameRef.current) frameRef.current = requestAnimationFrame(draw);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const controller = new ViewportController(
      container,
      {
        onChange: scheduleDraw,
        onTap: (imageX, imageY) => {
          const cell = cellAt(imageX, imageY);
          if (cell !== NO_CELL) propsRef.current.onRegionTap(cell);
        },
        onHover: (position) => {
          hoverRef.current = position;
          updateCursor();
        },
        canStrokeAt: (imageX, imageY) => Boolean(propsRef.current.fastPlacement) && isPlaceable(cellAt(imageX, imageY)),
        onStroke: (imageX, imageY, first) => {
          const cell = cellAt(imageX, imageY);
          if (cell === NO_CELL) return;
          if (first) {
            strokeCellRef.current = cell;
            strokeColorRef.current = propsRef.current.puzzle.regionColor[cell];
            placeStrokeCell(cell, false);
          } else if (cell !== strokeCellRef.current) {
            placeAlong(strokeCellRef.current, cell);
            strokeCellRef.current = cell;
          }
        },
      },
      {
        maxScreenPxPerUnit: MAX_SCREEN_PX_PER_BEAD,
        touchSlopPx: () => touchSlopPx(Boolean(propsRef.current.kidMode)),
      },
    );
    controllerRef.current = controller;
    return () => {
      controller.destroy();
      controllerRef.current = null;
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.setContentSize(props.puzzle.width, props.puzzle.height);
  }, [props.puzzle]);

  useEffect(() => {
    if (props.fitRequest) controllerRef.current?.fit();
  }, [props.fitRequest]);

  useEffect(() => {
    if (!props.hintRequest) return;
    const controller = controllerRef.current;
    const { puzzle, onHintResult } = propsRef.current;
    if (!controller) return;
    const center = controller.viewCenter();
    let best = NO_CELL;
    let bestDistance = Infinity;
    for (let cell = 0; cell < puzzle.regionCount; cell++) {
      if (!isHintTarget(propsRef.current, cell)) continue;
      const distance = Math.hypot(puzzle.anchorX[cell] - center.x, puzzle.anchorY[cell] - center.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = cell;
      }
    }
    onHintResult?.(best !== NO_CELL);
    if (best === NO_CELL) return;
    // Hints pan to the bead at the user's current zoom.
    controller.flyTo(puzzle.anchorX[best], puzzle.anchorY[best], controller.transform.scale, HINT_FLIGHT_MS);
    hintRef.current = { cell: best, startedAt: performance.now() };
    scheduleDraw();
  }, [props.hintRequest]);

  useEffect(() => {
    scheduleDraw();
    updateCursor();
  }, [sprites, props.filled, props.mode, props.highlightColor, props.original, props.realistic]);

  const cursorStyle = useMemo(() => {
    const { puzzle, highlightColor } = props;
    const paintHex = highlightColor === null ? DEFAULT_BRUSH_HEX : paletteHex(puzzle.palette, highlightColor);
    return boardCursorVariables(paintHex) as CSSProperties;
  }, [props.puzzle, props.highlightColor]);

  return (
    <div ref={containerRef} className="puzzle-view" tabIndex={0} aria-label="Bead board" style={cursorStyle}>
      <canvas ref={canvasRef} />
    </div>
  );
}
