import { useEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { roomInfo, roomLook } from '../studio/catalog';
import { finishedArt } from '../studio/artImage';
import type { ArtInfo, Decor, ShowcaseScene, ZoomLevel } from '../studio/scene3d';
import type { ProjectMeta } from '../storage/projects';
import type { Wallet } from '../storage/studio';
import { CoinIcon } from './CoinIcon';
import { RemakeDialog, type RemakeMode } from './RemakeDialog';
import { ShopDialog } from './ShopDialog';
import { ShowcaseOptionsDialog } from './ShowcaseOptionsDialog';

/** A slow drag farther than this share of the stage width still swipes to the next picture. */
const SWIPE_SHARE = 0.5;
/** A quick flick, in px per ms, over at least this share of the width swipes. */
const FLICK_SPEED = 0.5;
const FLICK_MIN_SHARE = 0.06;
/** A pause this long before letting go means the finger stopped, not a flick. */
const FLICK_STALE_MS = 90;
const VELOCITY_SMOOTHING = 0.5;
/** Moving the finger this share of the stage reaches full tilt. */
const TILT_REACH_SHARE = 0.25;
/** How much of a drag the picture follows sideways. */
const DRAG_FOLLOW = 0.35;
/** A pinch that grows or shrinks past these ratios steps the zoom level. */
const PINCH_STEP = { in: 1.25, out: 0.8 };
/** Close-up zoom beyond this pans with one finger instead of swiping. */
const PANNING_SCALE = 1.01;
/** Each picture hangs a little crooked, the same way every time. */
const MAX_HANG_RADIANS = 0.04;
const HANG_HASH = 2654435761;
const UINT32_RANGE = 2 ** 32;
const HALF = 0.5;
const DELETE_CONFIRM = (name: string) => `Delete "${name}"? This cannot be undone.`;
const REST_POSE = { x: 0, y: 0, drag: 0, held: false };
const ZOOM_LEVELS: ZoomLevel[] = ['out', 'medium', 'in'];
const ZOOM_LABELS: Record<ZoomLevel, string> = { out: 'See the room', medium: 'Normal view', in: 'Close up' };
const DATE_FORMAT: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' };

type Direction = 1 | -1;
type SceneState = 'loading' | 'ready' | 'failed';

interface ShowcaseScreenProps {
  finished: ProjectMeta[];
  wallet: Wallet;
  onWalletChange(wallet: Wallet): void;
  onClose(): void;
  onSaveImage(id: string): void;
  onPrint(id: string): void;
  onRemake(id: string, mode: RemakeMode): void;
  onDelete(id: string): void;
}

interface Gesture {
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastTime: number;
  velocity: number;
  width: number;
  panning: boolean;
}

interface Pinch {
  distance: number;
  midX: number;
  midY: number;
  total: number;
}

function hangAngle(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), HANG_HASH) >>> 0;
  return (hash / UINT32_RANGE - HALF) * 2 * MAX_HANG_RADIANS;
}

function ZoomIcon({ level }: { level: ZoomLevel }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="zoom-icon">
      {level === 'medium' ? (
        <rect x="5" y="6" width="14" height="12" rx="1.5" />
      ) : (
        <>
          <circle cx="10.5" cy="10.5" r="6" />
          <path d="M15 15l5 5M7.5 10.5h6" />
          {level === 'in' && <path d="M10.5 7.5v6" />}
        </>
      )}
    </svg>
  );
}

/** Creates the 3D room on the canvas, loading three.js only when the showcase opens. */
function useShowcaseScene(canvasRef: RefObject<HTMLCanvasElement | null>) {
  const [scene, setScene] = useState<ShowcaseScene | null>(null);
  const [state, setState] = useState<SceneState>('loading');
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let created: ShowcaseScene | null = null;
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    import('../studio/scene3d')
      .then(({ createShowcaseScene }) => createShowcaseScene(canvas, finishedArt))
      .then((value) => {
        if (cancelled) return value.dispose();
        created = value;
        const fit = () => value.resize(canvas.clientWidth, canvas.clientHeight);
        fit();
        observer = new ResizeObserver(fit);
        observer.observe(canvas);
        setScene(value);
        setState('ready');
      })
      .catch(() => !cancelled && setState('failed'));
    return () => {
      cancelled = true;
      observer?.disconnect();
      created?.dispose();
    };
  }, [canvasRef]);
  return { scene, state, setState };
}

const CURTAIN_MAX_MS = 12000;

/** Finished paintings in a row along a room the player decorates with coins. */
export function ShowcaseScreen(props: ShowcaseScreenProps) {
  const { finished, wallet } = props;
  const room = roomInfo(wallet.room);
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<ZoomLevel>('medium');
  const [dialog, setDialog] = useState<'shop' | 'options' | 'remake' | null>(null);
  /** Decor key of the room last built, and decor key plus id of the painting last shown in it. */
  const [builtRoom, setBuiltRoom] = useState<string | null>(null);
  const [shownKey, setShownKey] = useState<string | null>(null);
  const [curtainExpired, setCurtainExpired] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<Pinch | null>(null);
  const closeScaleRef = useRef(1);
  const { scene, state, setState } = useShowcaseScene(canvasRef);

  const safeIndex = Math.min(index, Math.max(0, finished.length - 1));
  const current = finished[safeIndex];

  const decorKey = JSON.stringify([wallet.room, wallet.equipped[wallet.room], wallet.crooked[wallet.room]]);
  const decor = useMemo<Decor>(
    () => ({
      room: wallet.room,
      look: roomLook(wallet.room, wallet.equipped[wallet.room]),
      crooked: room.canHangCrooked && Boolean(wallet.crooked[wallet.room]),
    }),
    // The key captures everything the decoration depends on, so coin changes do not rebuild the room.
    [decorKey],
  );

  const artist = wallet.showSignature ? wallet.artistName || null : null;
  const itemsKey = JSON.stringify([
    finished.map((p) => [p.id, p.name, p.updatedAt]),
    artist,
    wallet.showDate,
    wallet.finishedAt,
  ]);
  const items = useMemo<ArtInfo[]>(
    () =>
      finished.map((project) => ({
        id: project.id,
        hang: hangAngle(project.id),
        lines: {
          title: project.name,
          artist,
          date: wallet.showDate
            ? new Date(wallet.finishedAt[project.id] ?? project.updatedAt).toLocaleDateString(undefined, DATE_FORMAT)
            : null,
        },
      })),
    [itemsKey],
  );

  // Each result is tagged with the decoration it was built for, so a late or batched result can
  // never open the curtain on a room that is still being built.
  useEffect(() => {
    if (!scene) return;
    scene.setDecor(decor).then(
      () => setBuiltRoom(decorKey),
      () => setState('failed'),
    );
  }, [scene, decor, decorKey, setState]);

  useEffect(() => {
    if (!scene) return;
    const shown = `${decorKey}|${items[safeIndex]?.id}`;
    void scene.setGallery(items, safeIndex).then(() => setShownKey(shown));
  }, [scene, decorKey, items, safeIndex]);

  const roomBuilt = builtRoom === decorKey;
  const artShown = !current || shownKey === `${decorKey}|${current.id}`;
  const curtainWaiting = !(roomBuilt && artShown);

  // A slow phone still gets its room: the curtain lifts after a while even if a picture is late.
  useEffect(() => {
    setCurtainExpired(false);
    if (!curtainWaiting) return;
    const timer = window.setTimeout(() => setCurtainExpired(true), CURTAIN_MAX_MS);
    return () => window.clearTimeout(timer);
  }, [curtainWaiting, decorKey]);

  useEffect(() => {
    scene?.setZoom(zoom);
    closeScaleRef.current = 1;
  }, [scene, zoom]);

  // The curtain stays down until the room and the first picture are in place, so nothing pops in.
  const ready = state === 'failed' || !curtainWaiting || curtainExpired;

  const go = (direction: Direction) => {
    const next = safeIndex + direction;
    if (next < 0 || next >= finished.length) return;
    closeScaleRef.current = 1;
    setIndex(next);
  };

  const stepZoom = (direction: Direction) => {
    const next = ZOOM_LEVELS[ZOOM_LEVELS.indexOf(zoom) + direction];
    if (next) setZoom(next);
  };

  const tiltPose = (event: PointerEvent, gesture: Gesture) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return REST_POSE;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    const clamp = (value: number) => Math.max(-1, Math.min(1, value));
    // Small movements tilt; the picture only follows the finger a little until a flick lets go.
    return {
      x: clamp(dx / (rect.width * TILT_REACH_SHARE)),
      y: clamp(dy / (rect.height * TILT_REACH_SHARE)),
      drag: (dx / rect.width) * DRAG_FOLLOW,
      held: true,
    };
  };

  const pinchMetrics = () => {
    const [a, b] = [...pointersRef.current.values()];
    return { distance: Math.hypot(a.x - b.x, a.y - b.y), midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2 };
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!current) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic or already-released pointers cannot be captured; the gesture still works.
    }
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointersRef.current.size === 2) {
      gestureRef.current = null;
      scene?.setPose(REST_POSE);
      pinchRef.current = { ...pinchMetrics(), total: 1 };
      return;
    }
    if (pointersRef.current.size > 2 || pinchRef.current) return;
    gestureRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      lastTime: event.timeStamp,
      velocity: 0,
      width: stageRef.current?.clientWidth ?? 1,
      panning: zoom === 'in' && closeScaleRef.current > PANNING_SCALE,
    };
    if (!gestureRef.current.panning) scene?.setPose(tiltPose(event, gestureRef.current));
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const pinch = pinchRef.current;
    if (pinch && pointersRef.current.size === 2) {
      const next = pinchMetrics();
      const ratio = next.distance / Math.max(1, pinch.distance);
      pinch.total *= ratio;
      if (zoom === 'in' && scene) {
        closeScaleRef.current = scene.closeUp(ratio, next.midX - pinch.midX, next.midY - pinch.midY);
      }
      Object.assign(pinch, next);
      return;
    }
    const gesture = gestureRef.current;
    if (!gesture) return;
    if (gesture.panning) {
      closeScaleRef.current = scene?.closeUp(1, event.clientX - gesture.lastX, event.clientY - gesture.lastY) ?? 1;
    } else {
      const elapsed = event.timeStamp - gesture.lastTime;
      if (elapsed > 0) {
        const instant = (event.clientX - gesture.lastX) / elapsed;
        gesture.velocity += (instant - gesture.velocity) * VELOCITY_SMOOTHING;
      }
      scene?.setPose(tiltPose(event, gesture));
    }
    gesture.lastX = event.clientX;
    gesture.lastY = event.clientY;
    gesture.lastTime = event.timeStamp;
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.delete(event.pointerId)) return;
    const pinch = pinchRef.current;
    if (pinch) {
      // Wait for every finger to lift, so the last one does not swipe.
      if (pointersRef.current.size > 0) return;
      pinchRef.current = null;
      if (zoom !== 'in' || closeScaleRef.current <= PANNING_SCALE) {
        if (pinch.total > PINCH_STEP.in) stepZoom(1);
        else if (pinch.total < PINCH_STEP.out) stepZoom(-1);
      }
      return;
    }
    const gesture = gestureRef.current;
    gestureRef.current = null;
    scene?.setPose(REST_POSE);
    if (!gesture || gesture.panning) return;
    const share = (event.clientX - gesture.startX) / gesture.width;
    const stale = event.timeStamp - gesture.lastTime > FLICK_STALE_MS;
    const flicked = !stale && Math.abs(gesture.velocity) > FLICK_SPEED && Math.abs(share) > FLICK_MIN_SHARE;
    if (flicked || Math.abs(share) > SWIPE_SHARE) go(share < 0 ? 1 : -1);
  };

  const handleDelete = () => {
    if (current && window.confirm(DELETE_CONFIRM(current.name))) props.onDelete(current.id);
  };

  return (
    <div className={`showcase room-${wallet.room}`}>
      <header className="showcase-header">
        <button type="button" className="button" onClick={props.onClose}>
          Back
        </button>
        <h1>{room.title}</h1>
        <div className="showcase-tools">
          <span className="coin-chip" aria-label={`${wallet.coins} coins`}>
            <CoinIcon /> {wallet.coins}
          </span>
          <button
            type="button"
            className="button icon-button"
            aria-label="Display options"
            onClick={() => setDialog('options')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="zoom-icon">
              <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
              <circle cx="16" cy="7" r="2" />
              <circle cx="10" cy="17" r="2" />
            </svg>
          </button>
          <button type="button" className="button primary" onClick={() => setDialog('shop')}>
            Shop
          </button>
        </div>
      </header>

      <canvas ref={canvasRef} className="showcase-canvas" aria-hidden="true" />
      <div
        ref={stageRef}
        className="art-stage"
        role="img"
        aria-label={current ? current.name : undefined}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        {!current && (
          <p className="showcase-empty">Finish a painting to hang it here. Every finished painting also earns coins.</p>
        )}
        {state === 'failed' && current && <p className="showcase-empty">3D view is not available on this device.</p>}
      </div>

      {current && (
        <div className="zoom-controls" role="group" aria-label="Zoom">
          {[...ZOOM_LEVELS].reverse().map((level) => (
            <button
              key={level}
              type="button"
              className={`button icon-button${zoom === level ? ' is-active' : ''}`}
              aria-label={ZOOM_LABELS[level]}
              aria-pressed={zoom === level}
              onClick={() => setZoom(level)}
            >
              <ZoomIcon level={level} />
            </button>
          ))}
        </div>
      )}

      {current && (
        <footer className="showcase-footer">
          <div className="showcase-nav">
            <button
              type="button"
              className="button nav-arrow"
              aria-label="Previous"
              disabled={safeIndex === 0}
              onClick={() => go(-1)}
            >
              &lsaquo;
            </button>
            <div className="placard">
              <strong>{current.name}</strong>
              <span>
                {safeIndex + 1} of {finished.length}
              </span>
            </div>
            <button
              type="button"
              className="button nav-arrow"
              aria-label="Next"
              disabled={safeIndex === finished.length - 1}
              onClick={() => go(1)}
            >
              &rsaquo;
            </button>
          </div>
          <div className="card-actions showcase-actions">
            <button type="button" className="link-button" onClick={() => props.onSaveImage(current.id)}>
              Save
            </button>
            <button type="button" className="link-button" onClick={() => props.onPrint(current.id)}>
              Print
            </button>
            <button type="button" className="link-button" onClick={() => setDialog('remake')}>
              Remake
            </button>
            <button type="button" className="link-button danger" onClick={handleDelete}>
              Delete
            </button>
          </div>
        </footer>
      )}

      <div className={`showcase-curtain${ready ? ' is-open' : ''}`} aria-hidden={ready}>
        <span className="curtain-brush" />
        <p>Hanging your art...</p>
      </div>
      {dialog === 'shop' && (
        <ShopDialog wallet={wallet} onWalletChange={props.onWalletChange} onClose={() => setDialog(null)} />
      )}
      {dialog === 'options' && (
        <ShowcaseOptionsDialog wallet={wallet} onWalletChange={props.onWalletChange} onClose={() => setDialog(null)} />
      )}
      {dialog === 'remake' && current && (
        <RemakeDialog
          project={current}
          onChoose={(mode) => {
            setDialog(null);
            props.onRemake(current.id, mode);
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
