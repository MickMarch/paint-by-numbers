import { useEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { roomInfo, roomLook, shopItem, type RoomId, type SlotId } from '../studio/catalog';
import { changeBoardColor, finishedArt } from '../studio/artImage';
import type { ArtInfo, Decor, ShowcaseScene, ZoomLevel } from '../studio/scene3d';
import { loadProject, saveShowcaseSnapshot, type ProjectMeta } from '../storage/projects';
import { buyItem, enterRoom, isNewRoom, missingUpgrade, unlockedRooms, type Wallet } from '../storage/studio';
import { swatch } from '../studio/swatches';
import type { BoardColorId } from '../engine/boards';
import { materialInfo, type GridMaterial } from '../engine/materials';
import { BoardColorDialog } from './BoardColorPicker';
import { CoinIcon } from './CoinIcon';
import { RemakeDialog, type RemakeMode } from './RemakeDialog';
import { RenameDialog } from './RenameDialog';
import { PriceButton, ShopDialog } from './ShopDialog';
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
/** A touch that barely moves and lifts quickly is a tap, which hides or shows the controls. */
const TAP = { maxMovePx: 10, maxMs: 300 };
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
/** A new painting starts flying onto the wall while the curtain is still rising. */
const ARRIVAL_DELAY_MS = 450;
/** Settle time before the latest painting is photographed for the gallery card. */
const SNAPSHOT_DELAY_MS = 2500;
const DATE_FORMAT: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' };

type Direction = 1 | -1;
type SceneState = 'loading' | 'ready' | 'failed';

interface ShowcaseScreenProps {
  finished: ProjectMeta[];
  wallet: Wallet;
  onWalletChange(wallet: Wallet): void;
  onClose(): void;
  /** Switches My art to the flat grid of every finished painting. */
  onShowGrid(): void;
  onSaveImage(id: string): void;
  onPrint(id: string): void;
  onRemake(id: string, mode: RemakeMode): void;
  onDelete(id: string): void;
  onRename(id: string, name: string): void;
  /** A painting just finished: the showcase opens on it and hangs it with a flourish. */
  arrivingId?: string | null;
}

interface Gesture {
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastTime: number;
  startTime: number;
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
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      finished.findIndex((p) => p.id === props.arrivingId),
    ),
  );
  const [zoom, setZoom] = useState<ZoomLevel>('medium');
  const [dialog, setDialog] = useState<'shop' | 'options' | 'remake' | 'rename' | 'board' | null>(null);
  /** A shop item shown in the room before it is bought. */
  const [preview, setPreview] = useState<string | null>(null);
  const [shopTab, setShopTab] = useState<SlotId | undefined>(undefined);
  const [revisions, setRevisions] = useState<Record<string, number>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [controlsHidden, setControlsHidden] = useState(false);
  const arrivalRef = useRef(props.arrivingId ?? null);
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

  const previewItem = preview ? shopItem(preview) : undefined;
  const equipped =
    previewItem?.room === wallet.room
      ? { ...wallet.equipped[wallet.room], [previewItem.slot]: previewItem.id }
      : wallet.equipped[wallet.room];
  const decorKey = JSON.stringify([wallet.room, equipped, wallet.crooked[wallet.room]]);
  const decor = useMemo<Decor>(
    () => ({
      room: wallet.room,
      look: roomLook(wallet.room, equipped),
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
    revisions,
  ]);
  const items = useMemo<ArtInfo[]>(
    () =>
      finished.map((project) => ({
        id: project.id,
        hang: hangAngle(project.id),
        revision: revisions[project.id] ?? 0,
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

  useEffect(() => {
    if (scene && arrivalRef.current) scene.prepareArrival(arrivalRef.current);
  }, [scene]);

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

  useEffect(() => {
    if (!ready || !scene || !arrivalRef.current) return;
    const timer = window.setTimeout(() => {
      arrivalRef.current = null;
      scene.releaseArrival();
    }, ARRIVAL_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [ready, scene]);

  // The gallery card shows the newest painting as it hangs in this room.
  // A preview is not the player's room, so it never becomes the card.
  const latestShown = ready && !curtainWaiting && !preview && zoom === 'medium' && safeIndex === 0 && current;
  useEffect(() => {
    if (!latestShown || !scene) return;
    const artId = latestShown.id;
    const timer = window.setTimeout(async () => {
      if (gestureRef.current || arrivalRef.current) return;
      const blob = await scene.snapshot();
      if (blob) await saveShowcaseSnapshot(artId, blob);
    }, SNAPSHOT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [latestShown, scene, decorKey, items]);

  // Pixel art can change its board color here, for free.
  const [board, setBoard] = useState<{ material: GridMaterial; color: BoardColorId | undefined } | null>(null);
  const currentId = current?.id;
  useEffect(() => {
    setBoard(null);
    if (!currentId) return;
    let cancelled = false;
    void loadProject(currentId).then((project) => {
      const puzzle = project?.data.puzzle;
      if (cancelled || puzzle?.kind !== 'beads') return;
      setBoard({ material: materialInfo(puzzle.material).id, color: puzzle.boardColor });
    });
    return () => {
      cancelled = true;
    };
  }, [currentId]);

  const pickBoard = async (id: string, color: BoardColorId) => {
    setBoard((value) => value && { ...value, color });
    await changeBoardColor(id, color);
    setRevisions((value) => ({ ...value, [id]: (value[id] ?? 0) + 1 }));
  };

  const rooms = unlockedRooms(wallet);
  const hasNewRoom = rooms.some((id) => isNewRoom(wallet, id));
  const pickRoom = async (id: RoomId) => {
    setPickerOpen(false);
    setPreview(null);
    if (id !== wallet.room) props.onWalletChange(await enterRoom(wallet, id));
  };

  const startPreview = (itemId: string) => {
    setShopTab(shopItem(itemId)?.slot);
    setDialog(null);
    setPreview(itemId);
  };

  const endPreview = () => {
    setPreview(null);
    setDialog('shop');
  };

  const previewNeeds = previewItem ? missingUpgrade(wallet, previewItem.id) : null;
  const previewShort = previewItem ? Math.max(0, previewItem.price - wallet.coins) : 0;

  const buyPreview = async (itemId: string) => {
    const next = await buyItem(wallet, itemId);
    if (!next) return;
    props.onWalletChange(next);
    endPreview();
  };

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
      startTime: event.timeStamp,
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
    if (!gesture) return;
    const moved = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY);
    if (moved < TAP.maxMovePx && event.timeStamp - gesture.startTime < TAP.maxMs) {
      setControlsHidden((hidden) => !hidden);
      return;
    }
    if (gesture.panning) return;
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
        <button type="button" className="button icon-button" aria-label="Back" onClick={props.onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="zoom-icon">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        {rooms.length > 1 ? (
          <div className="room-picker">
            <button
              type="button"
              className="room-picker-button"
              aria-haspopup="menu"
              aria-expanded={pickerOpen}
              onClick={() => setPickerOpen((open) => !open)}
            >
              <h1>{room.label}</h1>
              {hasNewRoom && <span className="new-dot" aria-label="A new room is open" />}
              <svg viewBox="0 0 24 24" aria-hidden="true" className="picker-chevron">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            {pickerOpen && (
              <>
                <div className="room-menu-backdrop" onClick={() => setPickerOpen(false)} />
                <ul className="room-menu" role="menu" aria-label="Rooms">
                  {rooms.map((id) => {
                    const info = roomInfo(id);
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          role="menuitemradio"
                          aria-checked={id === wallet.room}
                          className={id === wallet.room ? 'is-current' : ''}
                          onClick={() => void pickRoom(id)}
                        >
                          <span className="shop-sample" style={{ background: swatch(`room.${id}`) }} />
                          <span className="room-menu-label">{info.label}</span>
                          {isNewRoom(wallet, id) && <span className="new-badge">New</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        ) : (
          <h1>{room.label}</h1>
        )}
        <div className="showcase-tools">
          <span className="coin-chip" aria-label={`${wallet.coins} coins`}>
            <CoinIcon /> {wallet.coins}
          </span>
          <button
            type="button"
            className="button icon-button"
            aria-label="All art as a grid"
            onClick={props.onShowGrid}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="zoom-icon">
              <rect x="4" y="4" width="7" height="7" rx="1" />
              <rect x="13" y="4" width="7" height="7" rx="1" />
              <rect x="4" y="13" width="7" height="7" rx="1" />
              <rect x="13" y="13" width="7" height="7" rx="1" />
            </svg>
          </button>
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
          <button type="button" className="button primary" onClick={endPreview}>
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

      {previewItem && (
        <div className="preview-bar" role="region" aria-label="Preview">
          <p>
            Previewing <strong>{previewItem.label}</strong>
          </p>
          {previewNeeds ? (
            <p className="preview-note">Upgrade to {shopItem(previewNeeds)?.label} first.</p>
          ) : (
            previewShort > 0 && <p className="preview-note">{previewShort} more coins to buy it.</p>
          )}
          <div className="preview-actions">
            <button type="button" className="button" onClick={endPreview}>
              Back to shop
            </button>
            <PriceButton
              price={previewItem.price}
              label={previewItem.label}
              affordable={!previewNeeds && previewShort === 0}
              onBuy={() => void buyPreview(previewItem.id)}
            />
          </div>
        </div>
      )}

      {current && !previewItem && (
        <footer className={`showcase-footer${controlsHidden ? ' is-hidden' : ''}`} aria-hidden={controlsHidden}>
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
            <button
              type="button"
              className="placard"
              aria-label={`Rename ${current.name}`}
              onClick={() => setDialog('rename')}
            >
              <strong>{current.name}</strong>
              <span>
                {safeIndex + 1} of {finished.length}
              </span>
            </button>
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
              Download
            </button>
            <button type="button" className="link-button" onClick={() => props.onPrint(current.id)}>
              Print
            </button>
            {board && (
              <button type="button" className="link-button" onClick={() => setDialog('board')}>
                Board
              </button>
            )}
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
        <ShopDialog
          wallet={wallet}
          initialTab={shopTab}
          onWalletChange={props.onWalletChange}
          onPreview={startPreview}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'options' && (
        <ShowcaseOptionsDialog wallet={wallet} onWalletChange={props.onWalletChange} onClose={() => setDialog(null)} />
      )}
      {dialog === 'rename' && current && (
        <RenameDialog
          name={current.name}
          onSave={(name) => {
            setDialog(null);
            props.onRename(current.id, name);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'board' && current && board && (
        <BoardColorDialog
          material={board.material}
          value={board.color}
          onChange={(color) => pickBoard(current.id, color)}
          onClose={() => setDialog(null)}
        />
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
