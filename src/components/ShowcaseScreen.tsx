import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { finishedArtUrl } from '../studio/artImage';
import type { ProjectMeta } from '../storage/projects';
import type { Wallet } from '../storage/studio';
import { CoinIcon } from './CoinIcon';
import { RemakeDialog, type RemakeMode } from './RemakeDialog';
import { ShopDialog } from './ShopDialog';

/** A drag farther than this share of the stage width swipes to the next picture. */
const SWIPE_SHARE = 0.22;
const MAX_TILT_DEGREES = 14;
/** Extra turn per dragged pixel, so the card leans into the swipe. */
const DRAG_TURN_PER_PX = 0.05;
const DRAG_ROLL_PER_PX = 0.02;
/** Each picture hangs a little crooked, the same way every time. */
const MAX_HANG_DEGREES = 2.5;
const HANG_HASH = 2654435761;
const UINT32_RANGE = 2 ** 32;
const HALF = 0.5;
const PERCENT = 100;
const DELETE_CONFIRM = (name: string) => `Delete "${name}"? This cannot be undone.`;
const ROOM_TITLES: Record<string, string> = { fridge: 'On the fridge', gallery: 'My gallery', museum: 'My museum' };
const DEFAULT_ROOM_TITLE = 'My art';

type Direction = 1 | -1;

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
  return (hash / UINT32_RANGE - HALF) * 2 * MAX_HANG_DEGREES;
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

/** Finished paintings hung one at a time in a room the player decorates with coins. */
export function ShowcaseScreen(props: ShowcaseScreenProps) {
  const { finished, wallet } = props;
  const { room, frame, light, paper } = wallet.equipped;
  const [index, setIndex] = useState(0);
  const [enterFrom, setEnterFrom] = useState<Direction | null>(null);
  const [drag, setDrag] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [remakeOpen, setRemakeOpen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const startXRef = useRef(0);

  const safeIndex = Math.min(index, Math.max(0, finished.length - 1));
  const current = finished[safeIndex];
  const url = useArtUrl(current?.id);
  // Neighbors render ahead of time so a swipe shows them at once.
  useArtUrl(finished[safeIndex + 1]?.id);
  useArtUrl(finished[safeIndex - 1]?.id);

  const go = (direction: Direction) => {
    const next = safeIndex + direction;
    if (next < 0 || next >= finished.length) return;
    setEnterFrom(direction);
    setIndex(next);
  };

  const updateTilt = (event: PointerEvent) => {
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((event.clientX - rect.left) / rect.width - HALF) * 2;
    const y = ((event.clientY - rect.top) / rect.height - HALF) * 2;
    setTilt({ x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) });
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    startXRef.current = event.clientX;
    setDragging(true);
    updateTilt(event);
  };
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    updateTilt(event);
    if (dragging) setDrag(event.clientX - startXRef.current);
  };
  const handlePointerEnd = () => {
    if (!dragging) {
      setTilt({ x: 0, y: 0 });
      return;
    }
    const width = stageRef.current?.clientWidth ?? 1;
    if (Math.abs(drag) > width * SWIPE_SHARE) go(drag < 0 ? 1 : -1);
    setDragging(false);
    setDrag(0);
    setTilt({ x: 0, y: 0 });
  };

  const handleDelete = () => {
    if (current && window.confirm(DELETE_CONFIRM(current.name))) props.onDelete(current.id);
  };

  const cardStyle = {
    '--hang': `${current ? hangAngle(current.id) : 0}deg`,
    '--tilt-x': `${tilt.x * MAX_TILT_DEGREES + drag * DRAG_TURN_PER_PX}deg`,
    '--tilt-y': `${-tilt.y * MAX_TILT_DEGREES}deg`,
    '--drag': `${drag}px`,
    '--roll': `${drag * DRAG_ROLL_PER_PX}deg`,
    '--glare-x': `${(tilt.x * HALF + HALF) * PERCENT}%`,
    '--glare-y': `${(tilt.y * HALF + HALF) * PERCENT}%`,
  } as CSSProperties;

  return (
    <div className={`showcase room-${room} light-${light}`}>
      <header className="showcase-header">
        <button type="button" className="button" onClick={props.onClose}>
          Back
        </button>
        <h1>{ROOM_TITLES[room] ?? DEFAULT_ROOM_TITLE}</h1>
        <div className="showcase-tools">
          <span className="coin-chip" aria-label={`${wallet.coins} coins`}>
            <CoinIcon /> {wallet.coins}
          </span>
          <button type="button" className="button primary" onClick={() => setShopOpen(true)}>
            Shop
          </button>
        </div>
      </header>

      <div className="room-scene" aria-hidden="true">
        {room === 'fridge' && (
          <div className="fridge">
            <span className="fridge-freezer" />
            <span className="fridge-handle fridge-handle-top" />
            <span className="fridge-handle fridge-handle-bottom" />
          </div>
        )}
        <span className="room-floor" />
      </div>

      <div
        ref={stageRef}
        className="art-stage"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
      >
        {current ? (
          <div
            key={current.id}
            ref={cardRef}
            className={`art-card frame-${frame} paper-${paper}${dragging ? ' is-dragging' : ''}${
              enterFrom === 1 ? ' enter-from-right' : enterFrom === -1 ? ' enter-from-left' : ''
            }`}
            style={cardStyle}
          >
            <div className="art-surface">
              {url ? <img src={url} alt={current.name} draggable={false} /> : <span className="art-loading" />}
              <span className="art-paper" />
              <span className="art-glare" />
            </div>
            {frame === 'magnet' && <span className="art-magnet" />}
            {frame === 'tape' && (
              <>
                <span className="art-tape art-tape-left" />
                <span className="art-tape art-tape-right" />
              </>
            )}
          </div>
        ) : (
          <p className="showcase-empty">Finish a painting to hang it here. Every finished painting also earns coins.</p>
        )}
      </div>
      <div className="room-light" aria-hidden="true" />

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
