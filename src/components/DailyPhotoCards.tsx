import { useEffect, useState } from 'react';
import {
  DAILY_SOURCES,
  creditLine,
  fetchDailyPreview,
  type DailyPreview,
  type DailySourceId,
} from '../engine/dailyPhoto';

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

/** Picsum names are just the date, so its card names the photographer instead. */
function cardCaption(preview: DailyPreview): string {
  return preview.source === 'picsum' ? `By ${preview.credit.author}` : preview.name;
}

interface DailyPhotoCardsProps {
  disabled: boolean;
  onPick(preview: DailyPreview): void;
}

/** Gallery cards showing today's free photos, ready to paint with one tap. */
export function DailyPhotoCards({ disabled, onPick }: DailyPhotoCardsProps) {
  const previews = useDailyPreviews();
  return (
    <>
      {DAILY_SOURCES.map((source) => {
        const preview = previews[source.id];
        if (preview === 'failed') return null;
        const ready = preview !== 'loading';
        return (
          <article key={source.id} className="gallery-card daily-card">
            <button
              type="button"
              className="card-open"
              disabled={disabled || !ready}
              title={ready ? creditLine(preview.credit) : source.description}
              onClick={() => ready && onPick(preview)}
            >
              <span className={`card-thumb${ready ? '' : ' is-loading'}`}>
                {ready && <img src={preview.thumbUrl} alt="" />}
                <span className="daily-badge">Today</span>
              </span>
              <span className="card-title">{source.label}</span>
              <span className="card-status">{ready ? cardCaption(preview) : 'Loading...'}</span>
            </button>
          </article>
        );
      })}
    </>
  );
}
