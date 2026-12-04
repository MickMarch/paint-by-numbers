import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { finishedArtUrl } from '../studio/artImage';
import type { ShowcaseScene } from '../studio/scene3d';
import type { ProjectMeta } from '../storage/projects';
import type { Wallet } from '../storage/studio';
import { CoinIcon } from './CoinIcon';
import { RemakeDialog, type RemakeMode } from './RemakeDialog';
import { ShopDialog } from './ShopDialog';

/** A drag farther than this share of the stage width swipes to the next picture. */
const SWIPE_SHARE = 0.22;
/** Each picture hangs a little crooked, the same way every time. */
const MAX_HANG_RADIANS = 0.04;
const HANG_HASH = 2654435761;
const UINT32_RANGE = 2 ** 32;
const HALF = 0.5;
const DELETE_CONFIRM = (name: string) => `Delete "${name}"? This cannot be undone.`;
const ROOM_TITLES: Record<string, string> = { fridge: 'On the fridge', gallery: 'My gallery', museum: 'My museum' };
const DEFAULT_ROOM_TITLE = 'My art';
const REST_POSE = { x: 0, y: 0, drag: 0, held: false };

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

function hangAngle(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), HANG_HASH) >>> 0;
  return (hash / UINT32_RANGE - HALF) * 2 * MAX_HANG_RADIANS;
}

function useArtUrl(id: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    if (!id) return;
    let cancelled = false;
    void finishedArtUrl(id).then((value) => !cancelled && setUrl(value));
    return () => {
      cancelled = true;
    };
  }, [id]);
  return url;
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
      .then(({ createShowcaseScene }) => createShowcaseScene(canvas))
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

/** Finished paintings hung one at a time in a room the player decorates with coins. */
export function ShowcaseScreen(props: ShowcaseScreenProps) {
  const { finished, wallet } = props;
  const { equipped } = wallet;
  const [index, setIndex] = useState(0);
  const [shopOpen, setShopOpen] = useState(false);
  const [remakeOpen, setRemakeOpen] = useState(false);
  const [decorReady, setDecorReady] = useState(false);
  const [shownId, setShownId] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const enterFromRef = useRef<Direction | null>(null);
  const dragRef = useRef<{ startX: number; drag: number } | null>(null);
  const { scene, state, setState } = useShowcaseScene(canvasRef);

  const safeIndex = Math.min(index, Math.max(0, finished.length - 1));
  const current = finished[safeIndex];
  const url = useArtUrl(current?.id);
  // Neighbors render ahead of time so a swipe shows them at once.
  useArtUrl(finished[safeIndex + 1]?.id);
  useArtUrl(finished[safeIndex - 1]?.id);

  useEffect(() => {
    if (!scene) return;
    scene.setDecor(equipped).then(
      () => setDecorReady(true),
      () => setState('failed'),
    );
  }, [scene, equipped, setState]);

  useEffect(() => {
    if (!scene || !current || !url) return;
    const enterFrom = enterFromRef.current;
    enterFromRef.current = null;
    void scene
      .setArt({ id: current.id, url, hang: hangAngle(current.id), enterFrom })
      .then(() => setShownId(current.id));
  }, [scene, current, url]);

  useEffect(() => {
    if (scene && !current) void scene.setArt(null);
  }, [scene, current]);

  // The curtain stays down until the room and the first picture are in place, so nothing pops in.
  const ready = state === 'failed' || (decorReady && (!current || shownId !== null));

  const go = (direction: Direction) => {
    const next = safeIndex + direction;
    if (next < 0 || next >= finished.length) return;
    enterFromRef.current = direction;
    setIndex(next);
  };

  const poseFrom = (event: PointerEvent, held: boolean) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return REST_POSE;
    const x = ((event.clientX - rect.left) / rect.width - HALF) * 2;
    const y = ((event.clientY - rect.top) / rect.height - HALF) * 2;
    const drag = dragRef.current ? (event.clientX - dragRef.current.startX) / rect.width : 0;
    return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)), drag, held };
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!current) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic or already-released pointers cannot be captured; the drag still works.
    }
    dragRef.current = { startX: event.clientX, drag: 0 };
    scene?.setPose(poseFrom(event, true));
  };
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const pose = poseFrom(event, true);
    dragRef.current.drag = pose.drag;
    scene?.setPose(pose);
  };
  const handlePointerEnd = () => {
    const drag = dragRef.current?.drag ?? 0;
    dragRef.current = null;
    if (Math.abs(drag) > SWIPE_SHARE) go(drag < 0 ? 1 : -1);
    scene?.setPose(REST_POSE);
  };

  const handleDelete = () => {
    if (current && window.confirm(DELETE_CONFIRM(current.name))) props.onDelete(current.id);
  };

  return (
    <div className={`showcase room-${equipped.room} light-${equipped.light}`}>
      <header className="showcase-header">
        <button type="button" className="button" onClick={props.onClose}>
          Back
        </button>
        <h1>{ROOM_TITLES[equipped.room] ?? DEFAULT_ROOM_TITLE}</h1>
        <div className="showcase-tools">
          <span className="coin-chip" aria-label={`${wallet.coins} coins`}>
            <CoinIcon /> {wallet.coins}
          </span>
          <button type="button" className="button primary" onClick={() => setShopOpen(true)}>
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
        {state === 'failed' && current && url && (
          <img className="showcase-fallback" src={url} alt={current.name} draggable={false} />
        )}
      </div>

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
            <button type="button" className="link-button" onClick={() => setRemakeOpen(true)}>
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
      {shopOpen && (
        <ShopDialog wallet={wallet} onWalletChange={props.onWalletChange} onClose={() => setShopOpen(false)} />
      )}
      {remakeOpen && current && (
        <RemakeDialog
          project={current}
          onChoose={(mode) => {
            setRemakeOpen(false);
            props.onRemake(current.id, mode);
          }}
          onClose={() => setRemakeOpen(false)}
        />
      )}
    </div>
  );
}
