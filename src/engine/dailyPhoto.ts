/** Free photo services that publish a new picture every day and need no API key. */
export type DailySourceId = 'picsum' | 'wikimedia';

export interface DailySource {
  id: DailySourceId;
  label: string;
  description: string;
}

export const DAILY_SOURCES: readonly DailySource[] = [
  { id: 'picsum', label: 'Daily photo', description: 'A free Unsplash photo, new every day' },
  { id: 'wikimedia', label: 'Wikipedia picture', description: "Wikimedia's picture of the day" },
];

/** Who made a downloaded photo, shown wherever the painting is. */
export interface PhotoCredit {
  author: string;
  /** Where the photo came from, e.g. "Unsplash". */
  site: string;
  url: string;
  license?: string;
  licenseUrl?: string;
}

export interface DailyPhoto {
  blob: Blob;
  name: string;
  credit: PhotoCredit;
}

const PICSUM_ORIGIN = 'https://picsum.photos';
/** Landscape 4:3, large enough for the finest working resolution's preview. */
const PICSUM_WIDTH = 1600;
const PICSUM_HEIGHT = 1200;
const PICSUM_ID_PATTERN = /\/id\/(\d+)\//;
const PICSUM_SITE = 'Unsplash';

const WIKIMEDIA_FEED = 'https://api.wikimedia.org/feed/v1/wikipedia/en/featured';
/** Wikimedia only serves thumbnails at its standard widths. */
const WIKIMEDIA_THUMB_WIDTH = 1920;
const WIKIMEDIA_THUMB_WIDTH_PATTERN = /\/\d+px-/;
const WIKIMEDIA_SITE = 'Wikimedia Commons';
const WIKIMEDIA_FALLBACK_NAME = 'Picture of the day';
/** Days to look back when today's feed has no picture yet. */
const WIKIMEDIA_DAYS_BACK = 3;
const API_USER_AGENT = 'paint-by-numbers (https://github.com/MickMarch/paint-by-numbers)';

const MAX_NAME_LENGTH = 40;
const ELLIPSIS = '...';
const ISO_DATE_LENGTH = 10;
const MS_PER_DAY = 86_400_000;
const DATE_PAD = 2;
const NAME_DATE_FORMAT: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };

/** UTC calendar day, so everyone gets the same photo on the same day. */
function utcDay(date: Date): string {
  return date.toISOString().slice(0, ISO_DATE_LENGTH);
}

function clipName(text: string): string {
  const trimmed = text.trim();
  return trimmed.length > MAX_NAME_LENGTH
    ? `${trimmed.slice(0, MAX_NAME_LENGTH - ELLIPSIS.length).trimEnd()}${ELLIPSIS}`
    : trimmed;
}

async function fetchOk(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response;
}

interface PicsumInfo {
  author: string;
  url: string;
}

async function fetchPicsum(today: Date): Promise<DailyPhoto> {
  const response = await fetchOk(`${PICSUM_ORIGIN}/seed/${utcDay(today)}/${PICSUM_WIDTH}/${PICSUM_HEIGHT}`);
  const blob = await response.blob();
  const id = PICSUM_ID_PATTERN.exec(response.url)?.[1];
  const info: PicsumInfo | null = id
    ? await fetchOk(`${PICSUM_ORIGIN}/id/${id}/info`)
        .then((info) => info.json() as Promise<PicsumInfo>)
        .catch(() => null)
    : null;
  return {
    blob,
    name: `Daily photo, ${today.toLocaleDateString(undefined, NAME_DATE_FORMAT)}`,
    credit: { author: info?.author ?? 'Unknown', site: PICSUM_SITE, url: info?.url ?? PICSUM_ORIGIN },
  };
}

interface WikimediaImage {
  title: string;
  thumbnail: { source: string };
  image: { source: string; width: number };
  file_page: string;
  artist?: { text: string };
  license?: { type: string; url?: string };
  description?: { text: string };
}

function wikimediaImageUrl(image: WikimediaImage): string {
  // Thumbnails are JPEG or PNG renders, so SVG and TIFF originals still load.
  return image.image.width > WIKIMEDIA_THUMB_WIDTH
    ? image.thumbnail.source.replace(WIKIMEDIA_THUMB_WIDTH_PATTERN, `/${WIKIMEDIA_THUMB_WIDTH}px-`)
    : image.thumbnail.source;
}

async function fetchWikimediaFeed(day: Date): Promise<WikimediaImage | null> {
  const [year, month, date] = [day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate()].map((part) =>
    String(part).padStart(DATE_PAD, '0'),
  );
  const response = await fetchOk(`${WIKIMEDIA_FEED}/${year}/${month}/${date}`, {
    headers: { 'Api-User-Agent': API_USER_AGENT },
  });
  const feed = (await response.json()) as { image?: WikimediaImage };
  return feed.image ?? null;
}

async function fetchWikimedia(today: Date): Promise<DailyPhoto> {
  let image: WikimediaImage | null = null;
  for (let back = 0; back < WIKIMEDIA_DAYS_BACK && !image; back++) {
    // A day can be missing early in its UTC morning, so a failed day falls back to the one before.
    image = await fetchWikimediaFeed(new Date(today.getTime() - back * MS_PER_DAY)).catch(() => null);
  }
  if (!image) throw new Error('No picture of the day was published');
  const blob = await (await fetchOk(wikimediaImageUrl(image))).blob();
  return {
    blob,
    name: clipName(image.description?.text || WIKIMEDIA_FALLBACK_NAME),
    credit: {
      author: image.artist?.text.trim() || 'Unknown',
      site: WIKIMEDIA_SITE,
      url: image.file_page,
      license: image.license?.type,
      licenseUrl: image.license?.url,
    },
  };
}

export async function fetchDailyPhoto(source: DailySourceId, today = new Date()): Promise<DailyPhoto> {
  return source === 'picsum' ? fetchPicsum(today) : fetchWikimedia(today);
}

export function creditLine(credit: PhotoCredit): string {
  const license = credit.license ? `, ${credit.license}` : '';
  return `Photo by ${credit.author} on ${credit.site}${license}`;
}
