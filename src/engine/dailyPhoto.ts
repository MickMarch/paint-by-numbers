/** Free photo services that publish a new picture every day and need no API key. */
export type DailySourceId = 'picsum' | 'wikimedia';

export interface DailySource {
  id: DailySourceId;
  label: string;
  description: string;
}

export const DAILY_SOURCES: readonly DailySource[] = [
  { id: 'picsum', label: 'Photo of the day', description: 'A free Unsplash photo, new every day' },
  { id: 'wikimedia', label: 'Wikipedia pick', description: "Wikimedia's picture of the day" },
];

/** Who made a downloaded photo, shown wherever the painting is. */
export interface PhotoCredit {
  author: string;
  /** Where the photo came from, e.g. "Unsplash". */
  site: string;
  url: string;
  license?: string;
  licenseUrl?: string;
  /** What the picture shows, kept from the artist until it is painted. */
  title?: string;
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
const PICSUM_THUMB_WIDTH = 480;
const PICSUM_THUMB_HEIGHT = 360;
const PICSUM_ID_PATTERN = /\/id\/(\d+)\//;
const PICSUM_SITE = 'Unsplash';

const WIKIMEDIA_FEED = 'https://api.wikimedia.org/feed/v1/wikipedia/en/featured';
/** Wikimedia only serves thumbnails at its standard widths. */
const WIKIMEDIA_THUMB_WIDTH = 1920;
/** Standard Wikimedia width that covers a gallery card on high-density screens. */
const WIKIMEDIA_CARD_WIDTH = 500;
const WIKIMEDIA_THUMB_WIDTH_PATTERN = /\/\d+px-/;
const WIKIMEDIA_SITE = 'Wikimedia Commons';
const WIKIMEDIA_NAME = 'Wikipedia pick';
const PICSUM_NAME = 'Daily photo';
/** Days to look back when today's feed has no picture yet. */
const WIKIMEDIA_DAYS_BACK = 3;
const API_USER_AGENT = 'paint-by-numbers (https://github.com/MickMarch/paint-by-numbers)';

const MAX_TITLE_LENGTH = 140;
const ELLIPSIS = '...';
const ISO_DATE_LENGTH = 10;
const MS_PER_DAY = 86_400_000;
const DATE_PAD = 2;
const NAME_DATE_FORMAT: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };

/** UTC calendar day, so everyone gets the same photo on the same day. */
function utcDay(date: Date): string {
  return date.toISOString().slice(0, ISO_DATE_LENGTH);
}

function clipText(text: string): string {
  const trimmed = text.trim();
  return trimmed.length > MAX_TITLE_LENGTH
    ? `${trimmed.slice(0, MAX_TITLE_LENGTH - ELLIPSIS.length).trimEnd()}${ELLIPSIS}`
    : trimmed;
}

/** Names say only the day, because the picture is a surprise. */
function dailyName(label: string, today: Date): string {
  return `${label}, ${today.toLocaleDateString(undefined, NAME_DATE_FORMAT)}`;
}

async function fetchOk(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response;
}

/** Today's photo from one source, enough to show a card before downloading the full image. */
export interface DailyPreview {
  source: DailySourceId;
  name: string;
  credit: PhotoCredit;
  /** Small image the gallery card draws its outlines from. */
  thumbUrl: string;
  /** Full-size image to paint. */
  photoUrl: string;
}

interface PicsumInfo {
  author: string;
  url: string;
}

async function previewPicsum(today: Date): Promise<DailyPreview> {
  // The seed redirect names the photo's id, which gives a stable full-size URL and the author.
  const thumb = await fetchOk(`${PICSUM_ORIGIN}/seed/${utcDay(today)}/${PICSUM_THUMB_WIDTH}/${PICSUM_THUMB_HEIGHT}`);
  const id = PICSUM_ID_PATTERN.exec(thumb.url)?.[1];
  const info: PicsumInfo | null = id
    ? await fetchOk(`${PICSUM_ORIGIN}/id/${id}/info`)
        .then((info) => info.json() as Promise<PicsumInfo>)
        .catch(() => null)
    : null;
  return {
    source: 'picsum',
    name: dailyName(PICSUM_NAME, today),
    credit: { author: info?.author ?? 'Unknown', site: PICSUM_SITE, url: info?.url ?? PICSUM_ORIGIN },
    thumbUrl: thumb.url,
    photoUrl: id
      ? `${PICSUM_ORIGIN}/id/${id}/${PICSUM_WIDTH}/${PICSUM_HEIGHT}`
      : `${PICSUM_ORIGIN}/seed/${utcDay(today)}/${PICSUM_WIDTH}/${PICSUM_HEIGHT}`,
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

/** Thumbnails are JPEG or PNG renders, so SVG and TIFF originals still load. */
function wikimediaThumbUrl(image: WikimediaImage, width: number): string {
  return image.image.width > width
    ? image.thumbnail.source.replace(WIKIMEDIA_THUMB_WIDTH_PATTERN, `/${width}px-`)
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

async function previewWikimedia(today: Date): Promise<DailyPreview> {
  let image: WikimediaImage | null = null;
  for (let back = 0; back < WIKIMEDIA_DAYS_BACK && !image; back++) {
    // A day can be missing early in its UTC morning, so a failed day falls back to the one before.
    image = await fetchWikimediaFeed(new Date(today.getTime() - back * MS_PER_DAY)).catch(() => null);
  }
  if (!image) throw new Error('No picture of the day was published');
  return {
    source: 'wikimedia',
    name: dailyName(WIKIMEDIA_NAME, today),
    credit: {
      author: image.artist?.text.trim() || 'Unknown',
      site: WIKIMEDIA_SITE,
      url: image.file_page,
      license: image.license?.type,
      licenseUrl: image.license?.url,
      title: image.description?.text && clipText(image.description.text),
    },
    thumbUrl: wikimediaThumbUrl(image, WIKIMEDIA_CARD_WIDTH),
    photoUrl: wikimediaThumbUrl(image, WIKIMEDIA_THUMB_WIDTH),
  };
}

/** One request per source per day, shared by every gallery visit. */
const previewCache = new Map<string, Promise<DailyPreview>>();

export function fetchDailyPreview(source: DailySourceId, today = new Date()): Promise<DailyPreview> {
  const key = `${source}:${utcDay(today)}`;
  let preview = previewCache.get(key);
  if (!preview) {
    preview = source === 'picsum' ? previewPicsum(today) : previewWikimedia(today);
    // A failed fetch is retried on the next visit rather than cached.
    preview.catch(() => previewCache.delete(key));
    previewCache.set(key, preview);
  }
  return preview;
}

export async function downloadDailyPhoto(preview: DailyPreview): Promise<DailyPhoto> {
  const blob = await (await fetchOk(preview.photoUrl)).blob();
  return { blob, name: preview.name, credit: preview.credit };
}

export function creditLine(credit: PhotoCredit): string {
  const license = credit.license ? `, ${credit.license}` : '';
  return `Photo by ${credit.author} on ${credit.site}${license}`;
}
