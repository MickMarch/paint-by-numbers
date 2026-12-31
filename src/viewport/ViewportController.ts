import {
  FIT_PADDING_PX,
  KEY_PAN_PX,
  KEY_ZOOM_FACTOR,
  MAX_SCREEN_PX_PER_IMAGE_PX,
  MIN_ZOOM_OF_FIT,
  PAN_KEEP_VISIBLE_PX,
  TAP_SLOP_PX,
  WHEEL_LINE_HEIGHT_PX,
  WHEEL_PAGE_HEIGHT_PX,
  WHEEL_ZOOM_SENSITIVITY,
} from './config';

/** Maps image coordinates to screen: screen = image * scale + (x, y). */
export interface ViewTransform {
  scale: number;
  x: number;
  y: number;
}

export interface Point {
  x: number;
  y: number;
}

type Gesture =
  | {
      kind: 'pan';
      pointerId: number;
      start: Point;
      origin: Point;
      slopPx: number;
      moved: boolean;
      tapEligible: boolean;
    }
  | { kind: 'stroke'; pointerId: number; start: Point; started: boolean }
  | { kind: 'pinch'; startDistance: number; startScale: number; anchor: Point }
  | null;

export interface ViewportCallbacks {
  onChange(): void;
  onTap(imageX: number, imageY: number): void;
  /** Mouse hover position in image space, or null when the pointer leaves or a drag starts. */
  onHover(position: Point | null): void;
  /**
   * Asked when a primary press lands at an image point. Returning true turns a drag from
   * there into a stroke (onStroke per move, starting at the press point) instead of a pan.
   */
  canStrokeAt?(imageX: number, imageY: number): boolean;
  onStroke?(imageX: number, imageY: number, first: boolean): void;
}

export interface ViewportOptions {
  /** Highest zoom, in screen px per content unit. */
  maxScreenPxPerUnit?: number;
  /** Finger travel (CSS px) that starts a pan, asked at every press so it can change while playing. */
  touchSlopPx?(): number;
}

export const DRAGGING_ATTRIBUTE = 'data-dragging';
const MOUSE_POINTER = 'mouse';
const TOUCH_POINTER = 'touch';

const PRIMARY_BUTTON = 0;
const WHEEL_DELTA_LINE = 1;
const WHEEL_DELTA_PAGE = 2;

/**
 * Unified pan/zoom for touch, mouse, trackpad and keyboard.
 * Touch: one-finger drag pans, pinch zooms, tap selects.
 * Desktop: drag pans, wheel or trackpad pinch zooms at the cursor, click selects,
 * +/- zoom, 0 fits, arrow keys pan.
 * When canStrokeAt accepts the press point, a one-pointer drag strokes instead of panning;
 * a second finger arriving first still turns it into a pinch.
 */
export class ViewportController {
  readonly transform: ViewTransform = { scale: 1, x: 0, y: 0 };
  private contentWidth = 1;
  private contentHeight = 1;
  private viewWidth = 1;
  private viewHeight = 1;
  private userAdjusted = false;
  private readonly pointers = new Map<number, Point>();
  private gesture: Gesture = null;
  private flightFrame = 0;
  private readonly resizeObserver: ResizeObserver;
  private readonly maxScreenPxPerUnit: number;
  private readonly touchSlopPx: () => number;

  constructor(
    private readonly element: HTMLElement,
    private readonly callbacks: ViewportCallbacks,
    options: ViewportOptions = {},
  ) {
    this.maxScreenPxPerUnit = options.maxScreenPxPerUnit ?? MAX_SCREEN_PX_PER_IMAGE_PX;
    this.touchSlopPx = options.touchSlopPx ?? (() => TAP_SLOP_PX);
    element.addEventListener('pointerdown', this.handlePointerDown);
    element.addEventListener('pointermove', this.handlePointerMove);
    element.addEventListener('pointerup', this.handlePointerUp);
    element.addEventListener('pointercancel', this.handlePointerCancel);
    element.addEventListener('pointerleave', this.handlePointerLeave);
    element.addEventListener('wheel', this.handleWheel, { passive: false });
    element.addEventListener('keydown', this.handleKeyDown);
    element.addEventListener('contextmenu', this.preventDefault);
    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(element);
    this.measure();
  }

  destroy(): void {
    this.element.removeEventListener('pointerdown', this.handlePointerDown);
    this.element.removeEventListener('pointermove', this.handlePointerMove);
    this.element.removeEventListener('pointerup', this.handlePointerUp);
    this.element.removeEventListener('pointercancel', this.handlePointerCancel);
    this.element.removeEventListener('pointerleave', this.handlePointerLeave);
    this.element.removeEventListener('wheel', this.handleWheel);
    this.element.removeEventListener('keydown', this.handleKeyDown);
    this.element.removeEventListener('contextmenu', this.preventDefault);
    this.resizeObserver.disconnect();
    this.cancelFlight();
  }

  get viewSize(): { width: number; height: number } {
    return { width: this.viewWidth, height: this.viewHeight };
  }

  setContentSize(width: number, height: number): void {
    const changed = width !== this.contentWidth || height !== this.contentHeight;
    this.contentWidth = width;
    this.contentHeight = height;
    if (changed || !this.userAdjusted) this.fit();
  }

  fit(): void {
    this.userAdjusted = false;
    const scale = this.fitScale();
    this.transform.scale = scale;
    this.transform.x = (this.viewWidth - this.contentWidth * scale) / 2;
    this.transform.y = (this.viewHeight - this.contentHeight * scale) / 2;
    this.callbacks.onChange();
  }

  zoomAt(screenX: number, screenY: number, factor: number): void {
    const anchor = this.screenToImage(screenX, screenY);
    const scale = this.clampScale(this.transform.scale * factor);
    this.transform.scale = scale;
    this.transform.x = screenX - anchor.x * scale;
    this.transform.y = screenY - anchor.y * scale;
    this.commit();
  }

  /** Image point currently at the center of the view. */
  viewCenter(): Point {
    return this.screenToImage(this.viewWidth / 2, this.viewHeight / 2);
  }

  /** Smoothly pans and zooms so the image point lands centered at the given scale. */
  flyTo(imageX: number, imageY: number, scale: number, durationMs: number): void {
    this.cancelFlight();
    const startCenter = this.viewCenter();
    const startScale = this.transform.scale;
    const endScale = this.clampScale(scale);
    const startedAt = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - startedAt) / durationMs);
      const eased = 1 - (1 - t) ** 3;
      const currentScale = startScale * (endScale / startScale) ** eased;
      const centerX = startCenter.x + (imageX - startCenter.x) * eased;
      const centerY = startCenter.y + (imageY - startCenter.y) * eased;
      this.transform.scale = currentScale;
      this.transform.x = this.viewWidth / 2 - centerX * currentScale;
      this.transform.y = this.viewHeight / 2 - centerY * currentScale;
      this.commit();
      this.flightFrame = t < 1 ? requestAnimationFrame(step) : 0;
    };
    this.flightFrame = requestAnimationFrame(step);
  }

  private cancelFlight(): void {
    if (this.flightFrame) cancelAnimationFrame(this.flightFrame);
    this.flightFrame = 0;
  }

  screenToImage(screenX: number, screenY: number): Point {
    const { scale, x, y } = this.transform;
    return { x: (screenX - x) / scale, y: (screenY - y) / scale };
  }

  private fitScale(): number {
    const availableWidth = Math.max(1, this.viewWidth - FIT_PADDING_PX * 2);
    const availableHeight = Math.max(1, this.viewHeight - FIT_PADDING_PX * 2);
    return Math.min(availableWidth / this.contentWidth, availableHeight / this.contentHeight);
  }

  private clampScale(scale: number): number {
    const fit = this.fitScale();
    const min = fit * MIN_ZOOM_OF_FIT;
    const max = Math.max(fit, this.maxScreenPxPerUnit);
    return Math.min(max, Math.max(min, scale));
  }

  private commit(): void {
    const t = this.transform;
    const scaledWidth = this.contentWidth * t.scale;
    const scaledHeight = this.contentHeight * t.scale;
    t.x = Math.min(this.viewWidth - PAN_KEEP_VISIBLE_PX, Math.max(PAN_KEEP_VISIBLE_PX - scaledWidth, t.x));
    t.y = Math.min(this.viewHeight - PAN_KEEP_VISIBLE_PX, Math.max(PAN_KEEP_VISIBLE_PX - scaledHeight, t.y));
    this.userAdjusted = true;
    this.callbacks.onChange();
  }

  private measure(): void {
    this.viewWidth = Math.max(1, this.element.clientWidth);
    this.viewHeight = Math.max(1, this.element.clientHeight);
  }

  private localPoint(event: { clientX: number; clientY: number }): Point {
    const rect = this.element.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private startPan(pointerId: number, tapEligible: boolean, slopPx = TAP_SLOP_PX): void {
    const point = this.pointers.get(pointerId);
    if (!point) return;
    this.gesture = {
      kind: 'pan',
      pointerId,
      start: { ...point },
      origin: { x: this.transform.x, y: this.transform.y },
      slopPx,
      moved: !tapEligible,
      tapEligible,
    };
  }

  private startPinch(): void {
    const [a, b] = [...this.pointers.values()];
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    this.gesture = {
      kind: 'pinch',
      startDistance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      startScale: this.transform.scale,
      anchor: this.screenToImage(mid.x, mid.y),
    };
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    this.cancelFlight();
    this.element.setPointerCapture(event.pointerId);
    this.element.focus({ preventScroll: true });
    this.pointers.set(event.pointerId, this.localPoint(event));
    if (this.pointers.size === 1) {
      const point = this.pointers.get(event.pointerId)!;
      const image = this.screenToImage(point.x, point.y);
      if (event.button === PRIMARY_BUTTON && this.callbacks.canStrokeAt?.(image.x, image.y)) {
        this.gesture = { kind: 'stroke', pointerId: event.pointerId, start: { ...point }, started: false };
      } else {
        const slopPx = event.pointerType === TOUCH_POINTER ? this.touchSlopPx() : TAP_SLOP_PX;
        this.startPan(event.pointerId, event.button === PRIMARY_BUTTON, slopPx);
      }
    } else if (this.pointers.size === 2) {
      this.startPinch();
    }
  };

  private setDragging(dragging: boolean): void {
    this.element.toggleAttribute(DRAGGING_ATTRIBUTE, dragging);
  }

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (!this.pointers.has(event.pointerId)) {
      if (event.pointerType === MOUSE_POINTER && this.pointers.size === 0) {
        const point = this.localPoint(event);
        this.callbacks.onHover(this.screenToImage(point.x, point.y));
      }
      return;
    }
    this.pointers.set(event.pointerId, this.localPoint(event));
    const gesture = this.gesture;
    if (!gesture) return;

    if (gesture.kind === 'pan' && gesture.pointerId === event.pointerId) {
      const point = this.pointers.get(event.pointerId)!;
      if (!gesture.moved && Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) > gesture.slopPx) {
        gesture.moved = true;
        // The pan begins here, so passing the threshold never makes the picture jump.
        gesture.start = { ...point };
      }
      if (gesture.moved) {
        this.setDragging(true);
        this.transform.x = gesture.origin.x + point.x - gesture.start.x;
        this.transform.y = gesture.origin.y + point.y - gesture.start.y;
        this.commit();
      }
    } else if (gesture.kind === 'stroke' && gesture.pointerId === event.pointerId) {
      const point = this.pointers.get(event.pointerId)!;
      if (!gesture.started) {
        if (Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) <= TAP_SLOP_PX) return;
        gesture.started = true;
        const start = this.screenToImage(gesture.start.x, gesture.start.y);
        this.callbacks.onStroke?.(start.x, start.y, true);
      }
      const image = this.screenToImage(point.x, point.y);
      this.callbacks.onStroke?.(image.x, image.y, false);
    } else if (gesture.kind === 'pinch' && this.pointers.size >= 2) {
      this.setDragging(true);
      const [a, b] = [...this.pointers.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const scale = this.clampScale((gesture.startScale * distance) / gesture.startDistance);
      this.transform.scale = scale;
      this.transform.x = mid.x - gesture.anchor.x * scale;
      this.transform.y = mid.y - gesture.anchor.y * scale;
      this.commit();
    }
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    const gesture = this.gesture;
    const isTap =
      gesture !== null &&
      gesture.kind !== 'pinch' &&
      gesture.pointerId === event.pointerId &&
      (gesture.kind === 'pan' ? gesture.tapEligible && !gesture.moved : !gesture.started);
    const point = this.pointers.get(event.pointerId);
    this.releasePointer(event.pointerId);
    if (!point) return;
    if (isTap) {
      // A finger that slid a little still paints where it first landed.
      const image = this.screenToImage(gesture.start.x, gesture.start.y);
      this.callbacks.onTap(image.x, image.y);
    }
    if (event.pointerType === MOUSE_POINTER) this.callbacks.onHover(this.screenToImage(point.x, point.y));
  };

  private readonly handlePointerCancel = (event: PointerEvent): void => {
    this.releasePointer(event.pointerId);
  };

  private readonly handlePointerLeave = (event: PointerEvent): void => {
    if (event.pointerType === MOUSE_POINTER && this.pointers.size === 0) this.callbacks.onHover(null);
  };

  private releasePointer(pointerId: number): void {
    this.pointers.delete(pointerId);
    if (this.element.hasPointerCapture(pointerId)) this.element.releasePointerCapture(pointerId);
    if (this.pointers.size >= 2) {
      this.startPinch();
    } else if (this.pointers.size === 1) {
      // Finishing a pinch with one finger still down continues as a pan, never a tap.
      const [remaining] = this.pointers.keys();
      this.startPan(remaining, false);
    } else {
      this.gesture = null;
      this.setDragging(false);
    }
  }

  private readonly handleWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.cancelFlight();
    const unit =
      event.deltaMode === WHEEL_DELTA_LINE
        ? WHEEL_LINE_HEIGHT_PX
        : event.deltaMode === WHEEL_DELTA_PAGE
          ? WHEEL_PAGE_HEIGHT_PX
          : 1;
    const factor = Math.exp(-event.deltaY * unit * WHEEL_ZOOM_SENSITIVITY);
    const point = this.localPoint(event);
    this.zoomAt(point.x, point.y, factor);
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const centerX = this.viewWidth / 2;
    const centerY = this.viewHeight / 2;
    switch (event.key) {
      case '+':
      case '=':
        this.zoomAt(centerX, centerY, KEY_ZOOM_FACTOR);
        break;
      case '-':
      case '_':
        this.zoomAt(centerX, centerY, 1 / KEY_ZOOM_FACTOR);
        break;
      case '0':
        this.fit();
        break;
      case 'ArrowLeft':
        this.transform.x += KEY_PAN_PX;
        this.commit();
        break;
      case 'ArrowRight':
        this.transform.x -= KEY_PAN_PX;
        this.commit();
        break;
      case 'ArrowUp':
        this.transform.y += KEY_PAN_PX;
        this.commit();
        break;
      case 'ArrowDown':
        this.transform.y -= KEY_PAN_PX;
        this.commit();
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  private readonly handleResize = (): void => {
    this.measure();
    if (this.userAdjusted) this.commit();
    else this.fit();
  };

  private readonly preventDefault = (event: Event): void => {
    event.preventDefault();
  };
}
