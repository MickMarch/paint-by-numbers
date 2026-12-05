import { useEffect, useState } from 'react';
import type { ProjectMeta } from '../storage/projects';
import { finishedCard } from '../studio/artImage';

const DATE_FORMAT: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };

interface ArtGridScreenProps {
  finished: ProjectMeta[];
  /** When each painting was last finished, kept by the wallet. */
  finishedAt: Record<string, number>;
  onOpen(id: string): void;
  onShowRoom(): void;
  onClose(): void;
}

/** Card pictures fill in as each one is drawn. They are cached for the session, so they are never revoked here. */
function useCardUrls(finished: ProjectMeta[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    for (const project of finished) {
      void finishedCard(project.id).then((url) => {
        if (url && !cancelled) setUrls((current) => ({ ...current, [project.id]: url }));
      });
    }
    return () => {
      cancelled = true;
    };
  }, [finished]);
  return urls;
}

/** Every finished painting as a flat card; opening one shows it in full detail to zoom around. */
export function ArtGridScreen({ finished, finishedAt, onOpen, onShowRoom, onClose }: ArtGridScreenProps) {
  const thumbnails = useCardUrls(finished);
  return (
    <main className="gallery art-grid">
      <header className="gallery-header">
        <button type="button" className="button icon-button" aria-label="Back" onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="zoom-icon">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <h1>My art</h1>
        <button type="button" className="button" onClick={onShowRoom}>
          3D room
        </button>
      </header>
      {finished.length === 0 ? (
        <p className="hint">Finish a painting and it shows up here.</p>
      ) : (
        <div className="gallery-grid">
          {finished.map((project) => (
            <button key={project.id} type="button" className="gallery-card art-card" onClick={() => onOpen(project.id)}>
              <span className="card-thumb">
                {thumbnails[project.id] && <img src={thumbnails[project.id]} alt="" />}
              </span>
              <span className="card-title">{project.name}</span>
              <span className="card-status">
                {new Date(finishedAt[project.id] ?? project.updatedAt).toLocaleDateString(undefined, DATE_FORMAT)}
              </span>
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
