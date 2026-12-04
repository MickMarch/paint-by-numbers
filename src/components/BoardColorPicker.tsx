import type { CSSProperties } from 'react';
import { BOARD_COLORS, boardColorInfo, type BoardColorId } from '../engine/boards';
import type { GridMaterial } from '../engine/materials';
import { boardStyle } from '../render/pieces';
import { Dialog } from './Dialog';

interface BoardColorPickerProps {
  material: GridMaterial;
  value: BoardColorId | undefined;
  onChange(color: BoardColorId): void;
}

/** Round swatches for the board behind pixel art. */
export function BoardColorPicker({ material, value, onChange }: BoardColorPickerProps) {
  const current = boardColorInfo(value).id;
  return (
    <div className="board-colors" role="radiogroup" aria-label="Board color">
      {BOARD_COLORS.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={current === option.id}
          aria-label={option.label}
          title={option.label}
          className={`board-swatch${current === option.id ? ' is-active' : ''}`}
          style={{ '--swatch': boardStyle(material, option.id).color } as CSSProperties}
          onClick={() => onChange(option.id)}
        />
      ))}
    </div>
  );
}

interface BoardColorDialogProps extends BoardColorPickerProps {
  onClose(): void;
}

export function BoardColorDialog({ onClose, ...picker }: BoardColorDialogProps) {
  return (
    <Dialog title="Board color" onClose={onClose} closeLabel="Done">
      <p className="dialog-note">Shows between the pieces. Free to change any time.</p>
      <BoardColorPicker {...picker} />
    </Dialog>
  );
}
