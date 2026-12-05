import { useEffect, useState } from 'react';
import type { Puzzle } from '../engine/pipeline';
import { EXPORT_SIZES, PRINT_DPI, exportDimensions, exportFile, renderExportImage } from '../render/exportImage';
import { downloadBlob } from '../storage/backup';
import { Dialog } from './Dialog';

const DEFAULT_SIZE_ID = 'large';
const ABORT_ERROR = 'AbortError';
const INCH_DIGITS = 1;
const INCH_MARK = '"';

interface SaveImageDialogProps {
  name: string;
  puzzle: Puzzle;
  filled: Uint8Array;
  onClose(): void;
}

type Render =
  { status: 'working' } | { status: 'ready'; file: File; url: string } | { status: 'failed'; message: string };

function canShareFile(file: File): boolean {
  try {
    return navigator.canShare?.({ files: [file] }) ?? false;
  } catch {
    return false;
  }
}

/**
 * Renders the painting at a chosen size before the save button is enabled, so the
 * share sheet opens straight from the tap, which phones require.
 */
export function SaveImageDialog({ name, puzzle, filled, onClose }: SaveImageDialogProps) {
  const [sizeId, setSizeId] = useState(DEFAULT_SIZE_ID);
  const [render, setRender] = useState<Render>({ status: 'working' });
  const size = EXPORT_SIZES.find((option) => option.id === sizeId) ?? EXPORT_SIZES[0];
  const isFinished = filled.every((value) => value === 1);

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    setRender({ status: 'working' });
    // Yield a frame so the working state paints before the canvas work blocks the thread.
    const frame = requestAnimationFrame(() => {
      renderExportImage(puzzle, filled, size.longSide)
        .then((blob) => {
          if (cancelled) return;
          url = URL.createObjectURL(blob);
          setRender({ status: 'ready', file: exportFile(blob, name), url });
        })
        .catch((err: unknown) => {
          if (!cancelled) setRender({ status: 'failed', message: err instanceof Error ? err.message : String(err) });
        });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (url) URL.revokeObjectURL(url);
    };
  }, [puzzle, filled, name, size.longSide]);

  const handleSave = () => {
    if (render.status !== 'ready') return;
    const { file } = render;
    if (!canShareFile(file)) {
      downloadBlob(file, file.name);
      return;
    }
    navigator.share({ files: [file], title: name }).catch((err: unknown) => {
      if (err instanceof Error && err.name === ABORT_ERROR) return;
      downloadBlob(file, file.name);
    });
  };

  return (
    <Dialog title="Save to device" onClose={onClose}>
      <p>
        {isFinished
          ? 'Your finished painting, ready for your photos.'
          : 'Painted areas show their colors. The rest keep their outlines and numbers, sized for the image.'}
      </p>
      <div className="size-options" role="radiogroup" aria-label="Image size">
        {EXPORT_SIZES.map((option) => {
          const { width, height } = exportDimensions(puzzle, option.longSide);
          const inches = `${(width / PRINT_DPI).toFixed(INCH_DIGITS)}${INCH_MARK} x ${(height / PRINT_DPI).toFixed(INCH_DIGITS)}${INCH_MARK}`;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={option.id === size.id}
              className="size-option"
              onClick={() => setSizeId(option.id)}
            >
              <strong>{option.label}</strong>
              <span>
                {width} x {height} px
              </span>
              <span>{inches}</span>
            </button>
          );
        })}
      </div>
      <p className="size-note">Inches are the print size at {PRINT_DPI} DPI, photo print sharpness.</p>
      <div className="export-preview">
        {render.status === 'ready' && <img src={render.url} alt={`Preview of ${name}`} />}
        {render.status === 'working' && <span className="hint">Drawing your image...</span>}
        {render.status === 'failed' && <span className="error-text">{render.message}</span>}
      </div>
      <button
        type="button"
        className="button primary dialog-save"
        disabled={render.status !== 'ready'}
        onClick={handleSave}
      >
        Save to device
      </button>
    </Dialog>
  );
}
