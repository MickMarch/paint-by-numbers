import { useRef, type ChangeEvent } from 'react';
import { BACKUP_ACCEPT } from '../storage/backup';
import type { ProjectMeta } from '../storage/projects';
import { InstallBanner } from './InstallBanner';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
/** Remind once unsaved changes are older than this. */
const BACKUP_REMINDER_DAYS = 7;

interface SafetyPanelProps {
  projects: ProjectMeta[];
  lastBackupAt: number | null;
  busy: boolean;
  message: string | null;
  onBackup(): void;
  onRestore(file: File): void;
}

function describeBackupAge(lastBackupAt: number | null): string {
  if (lastBackupAt === null) return 'Not backed up yet';
  const days = Math.floor((Date.now() - lastBackupAt) / MS_PER_DAY);
  if (days === 0) return 'Backed up today';
  if (days === 1) return 'Last backup: yesterday';
  return `Last backup: ${days} days ago`;
}

/** Backup, restore and install controls that protect paintings from cleared browser data. */
export function SafetyPanel({ projects, lastBackupAt, busy, message, onBackup, onRestore }: SafetyPanelProps) {
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const newestChange = projects.reduce((latest, project) => Math.max(latest, project.updatedAt), 0);
  const hasUnbackedChanges = lastBackupAt === null || newestChange > lastBackupAt;
  const isStale =
    hasUnbackedChanges && (lastBackupAt === null || Date.now() - lastBackupAt > BACKUP_REMINDER_DAYS * MS_PER_DAY);

  const handleRestoreInput = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) onRestore(file);
    event.target.value = '';
  };

  return (
    <section className="safety">
      <div className={`backup-bar${isStale ? ' is-stale' : ''}`}>
        <div className="backup-text">
          <strong>{describeBackupAge(lastBackupAt)}</strong>
          <span>Paintings live in this browser. A backup file keeps them safe if browser data is cleared.</span>
        </div>
        <div className="backup-actions">
          <button type="button" className="button primary" disabled={busy} onClick={onBackup}>
            {busy ? 'Working...' : 'Back up'}
          </button>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => restoreInputRef.current?.click()}
          >
            Restore
          </button>
          <input ref={restoreInputRef} type="file" accept={BACKUP_ACCEPT} onChange={handleRestoreInput} hidden />
        </div>
      </div>
      {message && <p className="safety-message">{message}</p>}

      <InstallBanner hasProjects={projects.length > 0} onBackup={onBackup} />
    </section>
  );
}
