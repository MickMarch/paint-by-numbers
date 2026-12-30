import { useEffect, useState } from 'react';
import type { PuzzleEngine } from '../engine/client';
import {
  DAILY_SOURCES,
  creditLine,
  fetchDailyPreview,
  type DailyPreview,
  type DailySource,
  type DailySourceId,
} from '../engine/dailyPhoto';
import { useDailyOutline } from '../hooks/useDailyOutline';

type PreviewState = DailyPreview | 'loading' | 'failed';

function useDailyPreviews(): Record<DailySourceId, PreviewState> {
  const [previews, setPreviews] = useState<Record<DailySourceId, PreviewState>>(
    () =>
      Object.fromEntries(DAILY_SOURCES.map((source) => [source.id, 'loading'])) as Record<DailySourceId, PreviewState>,
  );
  useEffect(() => {
    let cancelled = false;
    for (const source of DAILY_SOURCES) {
      fetchDailyPreview(source.id)
        .then((preview): PreviewState => preview)
        .catch((): PreviewState => 'failed')
        .then((state) => !cancelled && setPreviews((current) => ({ ...current, [source.id]: state })));
    }
    return () => {
      cancelled = true;
    };
  }, []);
  return previews;
}

interface DailyCardProps {
  source: DailySource;
  preview: DailyPreview | null;
  engine: PuzzleEngine | null;
  disabled: boolean;
  onPick(preview: DailyPreview): void;
}

/** Shows outlines only; the photo itself is a surprise until it is painted. */
function DailyCard({ source, preview, engine, disabled, onPick }: DailyCardProps) {
  const outline = useDailyOutline(engine, preview?.thumbUrl ?? null);
  return (
    <article className="gallery-card daily-card">
      <button
        type="button"
        className="card-open"
        disabled={disabled || !preview}
        title={preview ? creditLine(preview.credit) : source.description}
        onClick={() => preview && onPick(preview)}
      >
        <span className={`card-thumb${outline ? '' : ' is-loading'}`}>
          {outline && <img src={outline} alt="" />}
          <span className="daily-badge">Today</span>
        </span>
        <span className="card-title">{source.label}</span>
        <span className="card-status">{preview ? 'Surprise picture' : 'Loading...'}</span>
      </button>
    </article>
  );
}

interface DailyPhotoCardsProps {
  engine: PuzzleEngine | null;
  disabled: boolean;
  onPick(preview: DailyPreview): void;
}

/** Gallery cards for today's free photos, ready to paint with one tap. */
export function DailyPhotoCards({ engine, disabled, onPick }: DailyPhotoCardsProps) {
  const previews = useDailyPreviews();
  return (
    <>
      {DAILY_SOURCES.map((source) => {
        const preview = previews[source.id];
        if (preview === 'failed') return null;
        return (
          <DailyCard
            key={source.id}
            source={source}
            preview={preview === 'loading' ? null : preview}
            engine={engine}
            disabled={disabled}
            onPick={onPick}
          />
        );
      })}
    </>
  );
}
