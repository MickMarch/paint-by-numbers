import type { ProjectMeta } from '../storage/projects';
import { Dialog } from './Dialog';

export type RemakeMode = 'copy' | 'replace';

interface RemakeDialogProps {
  project: ProjectMeta;
  onChoose(mode: RemakeMode): void;
  onClose(): void;
}

/** Asks whether a remake becomes a new painting or starts this one over. */
export function RemakeDialog({ project, onChoose, onClose }: RemakeDialogProps) {
  const replaceDetail =
    project.percent > 0
      ? `Your progress (${project.percent}% painted) will be cleared.`
      : 'This painting is swapped for the new version.';
  return (
    <Dialog title={`Remake "${project.name}"`} onClose={onClose}>
      <p>You can change the settings next. What should happen to this painting?</p>
      <div className="dialog-choices">
        <button type="button" className="dialog-choice primary" onClick={() => onChoose('copy')}>
          <strong>Make a new painting</strong>
          <span>This one stays just as it is.</span>
        </button>
        <button type="button" className="dialog-choice" onClick={() => onChoose('replace')}>
          <strong>Start this one over</strong>
          <span>{replaceDetail} Nothing changes until you start the new version.</span>
        </button>
      </div>
    </Dialog>
  );
}
