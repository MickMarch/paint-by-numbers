import { useState } from 'react';
import { roomInfo } from '../studio/catalog';
import { updateOptions, type Wallet } from '../storage/studio';
import { Dialog } from './Dialog';

const NAME_MAX_LENGTH = 24;

interface ShowcaseOptionsDialogProps {
  wallet: Wallet;
  onWalletChange(wallet: Wallet): void;
  onClose(): void;
}

/** Free settings: the artist's signature, the date, and crooked hanging where it fits the room. */
export function ShowcaseOptionsDialog({ wallet, onWalletChange, onClose }: ShowcaseOptionsDialogProps) {
  const room = roomInfo(wallet.room);
  const [name, setName] = useState(wallet.artistName);

  const save = async (options: Parameters<typeof updateOptions>[1]) =>
    onWalletChange(await updateOptions(wallet, options));

  return (
    <Dialog title="Display options" onClose={onClose} closeLabel="Done">
      <label className="options-field">
        <span>Artist name</span>
        <input
          type="text"
          value={name}
          maxLength={NAME_MAX_LENGTH}
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
          onBlur={() => void save({ artistName: name.trim() })}
        />
      </label>
      <label className="options-toggle">
        <input
          type="checkbox"
          checked={wallet.showSignature}
          onChange={(event) => void save({ showSignature: event.target.checked })}
        />
        Sign my art
      </label>
      <label className="options-toggle">
        <input
          type="checkbox"
          checked={wallet.showDate}
          onChange={(event) => void save({ showDate: event.target.checked })}
        />
        Show the date it was finished
      </label>
      {room.canHangCrooked && (
        <label className="options-toggle">
          <input
            type="checkbox"
            checked={wallet.crooked[room.id] ?? false}
            onChange={(event) => void save({ crooked: { ...wallet.crooked, [room.id]: event.target.checked } })}
          />
          Hang art a little crooked
        </label>
      )}
    </Dialog>
  );
}
