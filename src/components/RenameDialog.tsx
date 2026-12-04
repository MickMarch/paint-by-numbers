import { useState, type FormEvent } from 'react';
import { Dialog } from './Dialog';

const NAME_MAX_LENGTH = 60;

interface RenameDialogProps {
  name: string;
  onSave(name: string): void;
  onClose(): void;
}

/** Gives a finished painting a new title, used on its nameplate and in every list. */
export function RenameDialog({ name, onSave, onClose }: RenameDialogProps) {
  const [value, setValue] = useState(name);
  const trimmed = value.trim();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (trimmed && trimmed !== name) onSave(trimmed);
    else onClose();
  };

  return (
    <Dialog title="Rename painting" onClose={onClose} closeLabel="Cancel">
      <form className="artist-form" onSubmit={submit}>
        <input
          type="text"
          value={value}
          maxLength={NAME_MAX_LENGTH}
          autoComplete="off"
          aria-label="Painting name"
          autoFocus
          onFocus={(event) => event.target.select()}
          onChange={(event) => setValue(event.target.value)}
        />
        <button type="submit" className="button primary" disabled={!trimmed}>
          Save name
        </button>
      </form>
    </Dialog>
  );
}
