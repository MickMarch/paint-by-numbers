import { useState, type FormEvent } from 'react';
import { Dialog } from './Dialog';

const NAME_MAX_LENGTH = 24;

interface ArtistNameDialogProps {
  onSave(name: string): void;
  onSkip(): void;
}

/** Asks once per visit until answered, so finished art can be signed. */
export function ArtistNameDialog({ onSave, onSkip }: ArtistNameDialogProps) {
  const [name, setName] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) onSave(name.trim());
  };

  return (
    <Dialog title="Who is the artist?" onClose={onSkip} closeLabel="Not now">
      <form className="artist-form" onSubmit={submit}>
        <p>Your name goes on every finished painting, with the date you finished it.</p>
        <input
          type="text"
          value={name}
          maxLength={NAME_MAX_LENGTH}
          placeholder="Your name"
          autoComplete="off"
          aria-label="Artist name"
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="button primary" disabled={!name.trim()}>
          Sign my art
        </button>
      </form>
    </Dialog>
  );
}
