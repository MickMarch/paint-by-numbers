import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { IS_DEV_CHANNEL } from '../channel';
import type { DailyPreview } from '../engine/dailyPhoto';
import { DailyPhotoCards } from './DailyPhotoCards';
import { BACKUP_ACCEPT } from '../storage/backup';
import { loadShowcaseSnapshot, loadThumbnail, type ProjectMeta } from '../storage/projects';
import { isFinished } from '../storage/studio';
import { CoinIcon } from './CoinIcon';
import { isIos, isStandalone } from '../pwa/useInstallPrompt';
import { InstallBanner } from './InstallBanner';
import { RemakeDialog, type RemakeMode } from './RemakeDialog';
import { SafetyPanel } from './SafetyPanel';
import { NextRoomBar } from './NextRoomBar';
import type { RoomProgress } from '../storage/studio';

const IMAGE_ACCEPT = 'image/*';
const DELETE_CONFIRM = (name: string) => `Delete "${name}"? This cannot be undone.`;

interface GalleryScreenProps {
  projects: ProjectMeta[] | null;
  error: string | null;
  loadingPhoto: boolean;
  onChoosePhoto(file: File): void;
  onDailyPhoto(preview: DailyPreview): void;
  onOpen(id: string): void;
  onRemake(id: string, mode: RemakeMode): void;
  onSaveImage(id: string): void;
  onPrint(id: string): void;
  onDelete(id: string): void;
  lastBackupAt: number | null;
  backupBusy: boolean;
  backupMessage: string | null;
  onBackup(): void;
  onRestore(file: File): void;
  coins: number;
  /** Null once every room is open. */
  nextRoom: RoomProgress | null;
  onOpenShowcase(): void;
}

function useThumbnailUrls(projects: ProjectMeta[] | null): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!projects) return;
    let cancelled = false;
    const created: string[] = [];
    void Promise.all(
      projects.map(async (project) => {
        const blob = await loadThumbnail(project.id);
        if (!blob || cancelled) return null;
        const url = URL.createObjectURL(blob);
        created.push(url);
        return [project.id, url] as const;
      }),
    ).then((entries) => {
      if (cancelled) return;
      setUrls(Object.fromEntries(entries.filter((entry) => entry !== null)));
    });
    return () => {
      cancelled = true;
      created.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [projects]);
  return urls;
}

function useSnapshotUrl(artId: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    if (!artId) return;
    let cancelled = false;
    let created: string | null = null;
    void loadShowcaseSnapshot(artId).then((blob) => {
      if (!blob || cancelled) return;
      created = URL.createObjectURL(blob);
      setUrl(created);
    });
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [artId]);
  return url;
}

export function GalleryScreen(props: GalleryScreenProps) {
  const { projects } = props;
  const thumbnails = useThumbnailUrls(projects);
  const restoreInputRef = useRef<HTMLInputElement>(null);
  const [remakeTarget, setRemakeTarget] = useState<ProjectMeta | null>(null);
  const handleRestoreInput = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) props.onRestore(file);
    event.target.value = '';
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) props.onChoosePhoto(file);
    event.target.value = '';
  };
  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (file) props.onChoosePhoto(file);
  };
  const handleDelete = (project: ProjectMeta) => {
    if (window.confirm(DELETE_CONFIRM(project.name))) props.onDelete(project.id);
  };

  const finished = (projects ?? []).filter(isFinished);
  const inProgress = (projects ?? []).filter((project) => !isFinished(project));
  const latestFinished = finished[0];
  const snapshotUrl = useSnapshotUrl(latestFinished?.id);

  const chooseLabel = props.loadingPhoto ? 'Loading photo...' : 'Choose a photo';
  const hasProjects = projects !== null && projects.length > 0;

  if (!hasProjects) {
    return (
      <main className="welcome" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop}>
        <h1>Paint by Numbers</h1>
        <p>Turn any photo into a paint by numbers you can color in.</p>
        <label className="button primary welcome-button">
          {chooseLabel}
          <input type="file" accept={IMAGE_ACCEPT} onChange={handleFileInput} hidden />
        </label>
        <p className="hint">or drop one here. Your paintings save on this device automatically.</p>
        <p className="hint">Or paint one of today's photos:</p>
        <div className="gallery-grid welcome-daily">
          <DailyPhotoCards disabled={props.loadingPhoto} onPick={props.onDailyPhoto} />
        </div>
        {isIos() && isStandalone() && (
          <p className="hint">Painted in Safari before? Back up there, then restore the file here.</p>
        )}
        <button
          type="button"
          className="link-button restore-link"
          disabled={props.backupBusy}
          onClick={() => restoreInputRef.current?.click()}
        >
          {props.backupBusy ? 'Restoring...' : 'Restore from a backup file'}
        </button>
        <input ref={restoreInputRef} type="file" accept={BACKUP_ACCEPT} onChange={handleRestoreInput} hidden />
        {props.backupMessage && <p className="hint">{props.backupMessage}</p>}
        <div className="welcome-install">
          <InstallBanner />
        </div>
        {props.error && <p className="error-text">{props.error}</p>}
      </main>
    );
  }

  return (
    <main className="gallery" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop}>
      <header className="gallery-header">
        <h1>Your paintings</h1>
        <span className="coin-chip" aria-label={`${props.coins} coins`}>
          <CoinIcon /> {props.coins}
        </span>
      </header>
      <SafetyPanel
        projects={projects}
        lastBackupAt={props.lastBackupAt}
        busy={props.backupBusy}
        message={props.backupMessage}
        onBackup={props.onBackup}
        onRestore={props.onRestore}
      />
      {props.error && <p className="error-text">{props.error}</p>}
      <div className="gallery-grid">
        <DailyPhotoCards disabled={props.loadingPhoto} onPick={props.onDailyPhoto} />
        <label className="gallery-card new-card">
          <span className="new-card-plus" aria-hidden="true">
            +
          </span>
          <span>{props.loadingPhoto ? 'Loading photo...' : 'New painting'}</span>
          <input type="file" accept={IMAGE_ACCEPT} onChange={handleFileInput} hidden />
        </label>
        <button type="button" className="gallery-card showcase-card" onClick={props.onOpenShowcase}>
          {snapshotUrl ? (
            <img className="showcase-card-room" src={snapshotUrl} alt="" />
          ) : (
            <span className="showcase-card-fridge">
              {latestFinished && thumbnails[latestFinished.id] && <img src={thumbnails[latestFinished.id]} alt="" />}
            </span>
          )}
          <span className="card-title">My art</span>
          <span className="card-status">
            {finished.length === 0
              ? 'Finish a painting to hang it here'
              : `${finished.length} finished ${finished.length === 1 ? 'painting' : 'paintings'}`}
          </span>
          {props.nextRoom && finished.length > 0 && <NextRoomBar progress={props.nextRoom} />}
        </button>
        {inProgress.map((project) => (
          <article key={project.id} className="gallery-card">
            <button type="button" className="card-open" onClick={() => props.onOpen(project.id)}>
              <span className="card-thumb">
                {thumbnails[project.id] && <img src={thumbnails[project.id]} alt="" />}
              </span>
              <span className="card-title">{project.name}</span>
              <span className="card-progress">
                <span className="card-bar" style={{ width: `${project.percent}%` }} />
              </span>
              <span className="card-status">{`${project.percent}% painted`}</span>
            </button>
            <div className="card-actions">
              <button type="button" className="link-button" onClick={() => setRemakeTarget(project)}>
                Remake
              </button>
              <button type="button" className="link-button" onClick={() => props.onPrint(project.id)}>
                Print
              </button>
              <button type="button" className="link-button" onClick={() => props.onSaveImage(project.id)}>
                Save
              </button>
              <button type="button" className="link-button danger" onClick={() => handleDelete(project)}>
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
      {remakeTarget && (
        <RemakeDialog
          project={remakeTarget}
          onChoose={(mode) => {
            setRemakeTarget(null);
            props.onRemake(remakeTarget.id, mode);
          }}
          onClose={() => setRemakeTarget(null)}
        />
      )}
      <p className="app-version">
        Version {__APP_VERSION__}
        {IS_DEV_CHANNEL && ' (dev build)'}
      </p>
    </main>
  );
}
