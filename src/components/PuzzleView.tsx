import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import type { PaintPuzzle } from '../engine/pipeline';
import { contrastingText, paletteHex, textOn } from '../render/colorUtils';
import { CURSOR_PAINT, CURSOR_PAN, boardCursorVariables } from '../render/cursors';
import { puzzleHighlight } from '../render/highlight';
import { OUTLINE_COLOR, renderUnderlay, shownColor } from '../render/raster';
import { VectorScene } from '../render/vectorScene';
import { ViewportController, type Point, type ViewportCallbacks } from '../viewport/ViewportController';
import { touchSlopPx } from '../viewport/swipe';
import { boardDisplayState, canPaint, isHintTarget, type BoardViewProps } from './boardViewProps';

/** Border width scales gently with zoom, clamped to a readable screen range. */
const BORDER_IMAGE_PX = 0.12;
const MIN_BORDER_SCREEN_PX = 0.8;
const MAX_BORDER_SCREEN_PX = 2.5;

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
/** Kid mode's always-on outline is a little thinner than a hint's. */
const KID_STROKE_SCREEN_PX = 3;
/** In kid mode a tap this close to a paintable area paints it, so small fingers can hit thin slivers. */
const KID_TAP_REACH_SCREEN_PX = 32;
/** Caps the searched square when zoomed far out, keeping each tap cheap. */
const MAX_KID_TAP_REACH_IMAGE_PX = 160;
const NO_REGION = -1;

const DEFAULT_BRUSH_HEX = '#4f46e5';

const LABEL_COLOR = '#55555c';
const LABEL_FONT_FAMILY = 'system-ui, sans-serif';
/** Labels are hidden until their region is at least this large on screen. */
const MIN_LABEL_SCREEN_RADIUS_PX = 6;
const LABEL_FONT_TO_RADIUS = 1.1;
const MAX_LABEL_FONT_PX = 28;

/** Vector region board for paint by numbers. */
export function PuzzleView(props: Omit<BoardViewProps<PaintPuzzle>, 'handleRef' | 'fastPlacement'>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const underlayRef = useRef<HTMLCanvasElement>(document.createElement('canvas'));
  const layersRef = useRef<{ fills: Map<string, Path2D>; borders: Path2D | null } | null>(null);
  const controllerRef = useRef<ViewportController | null>(null);
  const propsRef = useRef(props);
  const frameRef = useRef(0);
  const hoverRef = useRef<Point | null>(null);
  const hintRef = useRef({ region: NO_REGION, startedAt: 0 });
  propsRef.current = props;

  /** Brush over a region the selected color can fill, hand everywhere else. */
  const updateCursor = () => {
    const container = containerRef.current;
    if (!container) return;
    const hover = hoverRef.current;
    const { puzzle } = propsRef.current;
    let paintable = false;
    if (hover) {
      const x = Math.floor(hover.x);
      const y = Math.floor(hover.y);
      if (x >= 0 && y >= 0 && x < puzzle.width && y < puzzle.height) {
        paintable = isPaintable(puzzle.labels[y * puzzle.width + x]);
      }
    }
    container.dataset.cursor = paintable ? CURSOR_PAINT : CURSOR_PAN;
  };

  const isPaintable = (region: number): boolean => canPaint(propsRef.current, region);

  /** Paintable area with a pixel closest to the image point, searching a square of the given reach. */
  const nearestPaintableWithin = (imageX: number, imageY: number, reachPx: number): number => {
    const { puzzle } = propsRef.current;
    const reach = Math.min(MAX_KID_TAP_REACH_IMAGE_PX, Math.ceil(reachPx));
    const reachSq = reachPx * reachPx;
    const cx = Math.floor(imageX);
    const cy = Math.floor(imageY);
    let best = NO_REGION;
    let bestDistanceSq = Infinity;
    for (let y = Math.max(0, cy - reach); y <= Math.min(puzzle.height - 1, cy + reach); y++) {
      for (let x = Math.max(0, cx - reach); x <= Math.min(puzzle.width - 1, cx + reach); x++) {
        const distanceSq = (x - cx) ** 2 + (y - cy) ** 2;
        if (distanceSq > reachSq || distanceSq >= bestDistanceSq) continue;
        const region = puzzle.labels[y * puzzle.width + x];
        if (!isPaintable(region)) continue;
        best = region;
        bestDistanceSq = distanceSq;
      }
    }
    return best;
  };

  /** Area a hint should point at whose number is nearest the given image point. */
  const nearestHintTarget = (center: Point): number => {
    const { puzzle } = propsRef.current;
    let best = NO_REGION;
    let bestDistance = Infinity;
    for (let r = 0; r < puzzle.regionCount; r++) {
      if (!isHintTarget(propsRef.current, r)) continue;
      const distance = Math.hypot(puzzle.anchorX[r] - center.x, puzzle.anchorY[r] - center.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = r;
      }
    }
    return best;
  };

  const draw = () => {
    frameRef.current = 0;
    const canvas = canvasRef.current;
    const controller = controllerRef.current;
    if (!canvas || !controller) return;
    const { puzzle, filled, mode, original } = propsRef.current;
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
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.scale(t.scale, t.scale);
    if (mode === 'original' && original) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(original, 0, 0, puzzle.width, puzzle.height);
    } else {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(underlayRef.current, 0, 0, puzzle.width, puzzle.height);
      const layers = layersRef.current;
      if (layers) {
        for (const [color, path] of layers.fills) {
          ctx.fillStyle = color;
          ctx.fill(path);
        }
        if (layers.borders) {
          const screenWidth = Math.min(MAX_BORDER_SCREEN_PX, Math.max(MIN_BORDER_SCREEN_PX, BORDER_IMAGE_PX * t.scale));
          ctx.lineWidth = screenWidth / t.scale;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.strokeStyle = OUTLINE_COLOR;
          ctx.stroke(layers.borders);
        }
      }
      const kidRegion =
        propsRef.current.kidMode && mode === 'puzzle' ? nearestHintTarget(controller.viewCenter()) : NO_REGION;
      if (kidRegion !== NO_REGION) {
        ctx.lineWidth = KID_STROKE_SCREEN_PX / t.scale;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = HINT_COLOR;
        ctx.stroke(sceneRef.current!.regionPath(kidRegion));
      }
      const hint = hintRef.current;
      const elapsed = performance.now() - hint.startedAt;
      const pulseMs = propsRef.current.realistic ? MISTAKE_PULSE_MS : HINT_PULSE_MS;
      if (hint.region !== NO_REGION && elapsed < pulseMs && isHintTarget(propsRef.current, hint.region)) {
        const wave = (1 + Math.sin((elapsed / HINT_PULSE_PERIOD_MS) * Math.PI * 2)) / 2;
        ctx.globalAlpha = HINT_MIN_ALPHA + (1 - HINT_MIN_ALPHA) * wave;
        const outline = sceneRef.current!.regionPath(hint.region);
        if (propsRef.current.realistic) {
          ctx.lineWidth = MISTAKE_HALO_SCREEN_PX / t.scale;
          ctx.strokeStyle = MISTAKE_HALO_COLOR;
          ctx.stroke(outline);
        }
        ctx.lineWidth = HINT_STROKE_SCREEN_PX / t.scale;
        ctx.strokeStyle = HINT_COLOR;
        ctx.stroke(outline);
        ctx.globalAlpha = 1;
        scheduleDraw();
      }
    }
    ctx.restore();

    if (mode !== 'puzzle') return;
    const state = boardDisplayState(propsRef.current);
    const highlightText = textOn(puzzleHighlight(puzzle));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let currentFontSize = 0;
    for (let r = 0; r < puzzle.regionCount; r++) {
      if (filled[r] && !state.keepGuides) continue;
      const screenRadius = puzzle.anchorRadius[r] * t.scale;
      if (screenRadius < MIN_LABEL_SCREEN_RADIUS_PX) continue;
      const sx = puzzle.anchorX[r] * t.scale + t.x;
      const sy = puzzle.anchorY[r] * t.scale + t.y;
      if (sx < -screenRadius || sy < -screenRadius || sx > viewWidth + screenRadius || sy > viewHeight + screenRadius) {
        continue;
      }
      const fontSize = Math.round(Math.min(screenRadius * LABEL_FONT_TO_RADIUS, MAX_LABEL_FONT_PX));
      if (fontSize !== currentFontSize) {
        ctx.font = `${fontSize}px ${LABEL_FONT_FAMILY}`;
        currentFontSize = fontSize;
      }
      ctx.fillStyle = filled[r]
        ? contrastingText(puzzle.palette, shownColor(puzzle, state, r))
        : puzzle.regionColor[r] === state.highlightColor
          ? highlightText
          : LABEL_COLOR;
      ctx.fillText(String(puzzle.regionColor[r] + 1), sx, sy);
    }
  };

  const scheduleDraw = () => {
    if (!frameRef.current) frameRef.current = requestAnimationFrame(draw);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const callbacks: ViewportCallbacks = {
      onChange: scheduleDraw,
      onTap: (imageX, imageY) => {
        const { puzzle, onRegionTap, kidMode } = propsRef.current;
        const x = Math.floor(imageX);
        const y = Math.floor(imageY);
        const inside = x >= 0 && y >= 0 && x < puzzle.width && y < puzzle.height;
        const region = inside ? puzzle.labels[y * puzzle.width + x] : NO_REGION;
        if (kidMode && (region === NO_REGION || !isPaintable(region))) {
          const near = nearestPaintableWithin(imageX, imageY, KID_TAP_REACH_SCREEN_PX / controller.transform.scale);
          if (near !== NO_REGION) onRegionTap(near);
          return;
        }
        if (region !== NO_REGION) onRegionTap(region);
      },
      onHover: (position) => {
        hoverRef.current = position;
        updateCursor();
      },
    };
    const controller = new ViewportController(container, callbacks, {
      touchSlopPx: () => touchSlopPx(Boolean(propsRef.current.kidMode)),
    });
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

  const scene = useMemo(() => new VectorScene(props.puzzle), [props.puzzle]);

  useEffect(() => {
    if (props.fitRequest) controllerRef.current?.fit();
  }, [props.fitRequest]);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  useEffect(() => {
    if (!props.hintRequest) return;
    const controller = controllerRef.current;
    const { puzzle, onHintResult } = propsRef.current;
    if (!controller) return;
    const best = nearestHintTarget(controller.viewCenter());
    onHintResult?.(best !== NO_REGION);
    if (best === NO_REGION) return;
    // Hints pan to the area at the user's current zoom.
    controller.flyTo(puzzle.anchorX[best], puzzle.anchorY[best], controller.transform.scale, HINT_FLIGHT_MS);
    hintRef.current = { region: best, startedAt: performance.now() };
    scheduleDraw();
  }, [props.hintRequest]);

  useEffect(() => {
    const { puzzle } = props;
    const state = boardDisplayState(props);
    const underlay = underlayRef.current;
    underlay.width = puzzle.width;
    underlay.height = puzzle.height;
    const ctx = underlay.getContext('2d');
    if (!ctx) return;
    const image = ctx.createImageData(puzzle.width, puzzle.height);
    renderUnderlay(puzzle, state, image);
    ctx.putImageData(image, 0, 0);
    layersRef.current = { fills: scene.buildFillGroups(state), borders: scene.buildBorderPath(state) };
    scheduleDraw();
    updateCursor();
  }, [scene, props.filled, props.mode, props.highlightColor, props.kidMode, props.realistic]);

  useEffect(scheduleDraw, [props.original]);

  const cursorStyle = useMemo(() => {
    const { puzzle, highlightColor } = props;
    const paintHex = highlightColor === null ? DEFAULT_BRUSH_HEX : paletteHex(puzzle.palette, highlightColor);
    return boardCursorVariables(paintHex) as CSSProperties;
  }, [props.puzzle, props.highlightColor]);

  return (
    <div ref={containerRef} className="puzzle-view" tabIndex={0} aria-label="Puzzle canvas" style={cursorStyle}>
      <canvas ref={canvasRef} />
    </div>
  );
}
