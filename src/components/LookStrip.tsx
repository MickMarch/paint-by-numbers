import { CUSTOM_LOOK_ID, LOOK_PRESETS } from '../engine/config';

interface LookStripProps {
  thumbnails: Record<string, string>;
  selectedId: string;
  onSelect(id: string): void;
}

export function LookStrip({ thumbnails, selectedId, onSelect }: LookStripProps) {
  return (
    <div className="look-strip" role="radiogroup" aria-label="Look">
      {LOOK_PRESETS.map((preset) => {
        const url = thumbnails[preset.id];
        const selected = preset.id === selectedId;
        return (
          <button
            key={preset.id}
            type="button"
            role="radio"
            aria-checked={selected}
            className={`look-option${selected ? ' is-selected' : ''}`}
            onClick={() => onSelect(preset.id)}
          >
            <span className="look-thumb">{url ? <img src={url} alt="" /> : <span className="look-loading" />}</span>
            <span className="look-label">{preset.label}</span>
          </button>
        );
      })}
      {selectedId === CUSTOM_LOOK_ID && (
        <span className="look-option is-selected is-custom">
          <span className="look-thumb look-custom-mark">Custom</span>
          <span className="look-label">Custom</span>
        </span>
      )}
    </div>
  );
}
