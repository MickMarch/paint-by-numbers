import type { RoomProgress } from '../storage/studio';

const PERCENT = 100;

/** How close the next room is. The room itself stays a surprise until it opens. */
export function NextRoomBar({ progress }: { progress: RoomProgress }) {
  const { remaining, share } = progress;
  return (
    <span className="next-room">
      <span
        className="card-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={PERCENT}
        aria-valuenow={Math.round(share * PERCENT)}
      >
        <span className="card-bar" style={{ width: `${share * PERCENT}%` }} />
      </span>
      <span className="card-status">
        New room in {remaining} {remaining === 1 ? 'painting' : 'paintings'}
      </span>
    </span>
  );
}
