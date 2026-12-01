import { useMemo } from 'react';
import type { Puzzle } from '../engine/pipeline';
import { paletteHex } from '../render/colorUtils';
import { buildPaintKit, type PaintKit } from '../render/printKit';

const PERCENT_DIGITS = 1;
/** Colors under this share of the picture only need a dab of paint. */
const DAB_PERCENT = 0.5;

interface PrintKitScreenProps {
  name: string;
  puzzle: Puzzle;
  onClose(): void;
}

function OutlineSheet({ kit }: { kit: PaintKit }) {
  return (
    <svg className="print-art" viewBox={`0 0 ${kit.width} ${kit.height}`} role="img" aria-label="Numbered outline">
      <rect width={kit.width} height={kit.height} fill="#ffffff" />
      <path className="print-outline" d={kit.outlinePath} vectorEffect="non-scaling-stroke" />
      <g className="print-labels">
        {kit.labels.map((label, i) => (
          <text key={i} x={label.x} y={label.y} fontSize={label.size}>
            {label.text}
          </text>
        ))}
      </g>
    </svg>
  );
}

function ReferencePicture({ kit, palette }: { kit: PaintKit; palette: Uint8Array }) {
  return (
    <svg
      className="print-reference"
      viewBox={`0 0 ${kit.width} ${kit.height}`}
      role="img"
      aria-label="Finished picture"
    >
      {kit.colors.map((entry) => (
        <path key={entry.color} d={entry.path} fill={paletteHex(palette, entry.color)} />
      ))}
    </svg>
  );
}

function amountLabel(percent: number): string {
  return percent < DAB_PERCENT ? 'a dab' : `${percent.toFixed(PERCENT_DIGITS)}%`;
}

/** Print-ready pages for a kit: a numbered outline to paint on and a color key with a reference. */
export function PrintKitScreen({ name, puzzle, onClose }: PrintKitScreenProps) {
  const kit = useMemo(() => (puzzle.kind === 'beads' ? null : buildPaintKit(puzzle)), [puzzle]);

  return (
    <div className="print-kit">
      <header className="toolbar print-toolbar">
        <button type="button" className="button" onClick={onClose}>
          Back
        </button>
        <span className="progress-label">Printable kit</span>
        <div className="toolbar-actions">
          <button type="button" className="button primary" disabled={!kit} onClick={() => window.print()}>
            Print or save PDF
          </button>
        </div>
      </header>

      {!kit ? (
        <p className="print-note">Printable charts for pixel art are coming soon.</p>
      ) : (
        <div className="print-pages">
          <section className="print-page">
            <h1 className="print-title">{name}</h1>
            <p className="print-subtitle">Paint by numbers - {puzzle.colorCount} colors</p>
            <OutlineSheet kit={kit} />
          </section>

          <section className="print-page">
            <h1 className="print-title">{name} - color key</h1>
            <p className="print-subtitle">
              Paint each area in the color with its number. The share is how much of the picture each color covers, to
              help gauge how much paint to mix.
            </p>
            <ReferencePicture kit={kit} palette={puzzle.palette} />
            <ol className="print-key">
              {kit.colors.map((entry) => (
                <li key={entry.color} className="print-key-item">
                  <span className="print-key-number">{entry.color + 1}</span>
                  <span className="print-key-swatch" style={{ background: paletteHex(puzzle.palette, entry.color) }} />
                  <span className="print-key-hex">{paletteHex(puzzle.palette, entry.color).toUpperCase()}</span>
                  <span className="print-key-amount">{amountLabel(entry.percent)}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </div>
  );
}
