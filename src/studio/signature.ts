import { hashSeed } from './three-common';
import { seededRandom } from './textures';

/** Signature and date lines for one painting; null parts are hidden by the player's options. */
export interface SignatureLines {
  title: string;
  artist: string | null;
  date: string | null;
}

const CRAYON_FONT_FAMILY = 'Gochi Hand';
const CRAYON_FONT_URL = `${import.meta.env.BASE_URL}fonts/gochi-hand.woff2`;
const CRAYON_COLORS = ['#c81d25', '#1d4ed8', '#15803d', '#7e22ce', '#ea580c', '#0f766e'];
const CRAYON = {
  /** Text height as a share of the picture's shorter side. */
  size: 0.085,
  dateScale: 0.75,
  margin: 0.05,
  tilt: -0.06,
  /** Specks of paper showing through the wax. */
  specks: 900,
  speckRadius: 0.0035,
  /** Repeated strokes give the waxy, uneven fill. */
  passes: 3,
  jitter: 0.0025,
  passAlpha: 0.55,
};
const SERIF = 'Georgia, "Times New Roman", serif';

let fontReady: Promise<void> | null = null;

/** Loads the handwriting font once; drawing falls back to a system font if it fails. */
export function loadCrayonFont(): Promise<void> {
  fontReady ??= new FontFace(CRAYON_FONT_FAMILY, `url(${CRAYON_FONT_URL})`)
    .load()
    .then((face) => {
      document.fonts.add(face);
    })
    .catch(() => undefined);
  return fontReady;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
}

/** The painting as a canvas, signed in wax crayon at the bottom right when there is anything to sign. */
export async function crayonSignedCanvas(url: string, id: string, lines: SignatureLines | null) {
  const image = await loadImage(url);
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  const texts = [lines?.artist, lines?.date].filter((text): text is string => Boolean(text));
  if (texts.length === 0) return canvas;
  await loadCrayonFont();

  const short = Math.min(canvas.width, canvas.height);
  const size = short * CRAYON.size;
  const random = seededRandom(hashSeed(id));
  const color = CRAYON_COLORS[hashSeed(id) % CRAYON_COLORS.length];

  const ink = document.createElement('canvas');
  ink.width = canvas.width;
  ink.height = canvas.height;
  const inkCtx = ink.getContext('2d')!;
  inkCtx.fillStyle = color;
  inkCtx.textAlign = 'right';
  inkCtx.textBaseline = 'alphabetic';
  inkCtx.translate(canvas.width * (1 - CRAYON.margin), canvas.height * (1 - CRAYON.margin));
  inkCtx.rotate(CRAYON.tilt);
  for (let pass = 0; pass < CRAYON.passes; pass++) {
    inkCtx.globalAlpha = CRAYON.passAlpha;
    const dx = (random() - 0.5) * short * CRAYON.jitter;
    const dy = (random() - 0.5) * short * CRAYON.jitter;
    let y = 0;
    for (let i = texts.length - 1; i >= 0; i--) {
      const lineSize = i === texts.length - 1 && texts.length > 1 ? size * CRAYON.dateScale : size;
      inkCtx.font = `${lineSize}px "${CRAYON_FONT_FAMILY}", "Comic Sans MS", cursive`;
      inkCtx.fillText(texts[i], dx, y + dy);
      y -= lineSize * 1.05;
    }
  }
  inkCtx.setTransform(1, 0, 0, 1, 0, 0);
  inkCtx.globalAlpha = 1;
  inkCtx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < CRAYON.specks; i++) {
    inkCtx.beginPath();
    inkCtx.arc(
      canvas.width * (0.5 + random() * 0.5),
      canvas.height * (0.6 + random() * 0.4),
      short * CRAYON.speckRadius * random(),
      0,
      Math.PI * 2,
    );
    inkCtx.fill();
  }
  ctx.drawImage(ink, 0, 0);
  return canvas;
}

export interface PlateStyle {
  background: string;
  ink: string;
  /** A light line under the letters makes them look cut into the plate. */
  engraved: boolean;
}

const PLATE_SIZE = { width: 640, height: 200 };
const PLATE_TEXT = { title: 46, line: 32, maxTitleChars: 30 };

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}...`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}...`;
}

/** The face of a nameplate: the painting's title, then the artist and date. */
export function plateCanvas(lines: SignatureLines, style: PlateStyle): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = PLATE_SIZE.width;
  canvas.height = PLATE_SIZE.height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = style.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const second = [lines.artist, lines.date].filter(Boolean).join(', ');
  const maxWidth = canvas.width * 0.9;
  const rows: [string, number, string][] = [
    [lines.title.slice(0, PLATE_TEXT.maxTitleChars * 2), PLATE_TEXT.title, `italic 600 ${PLATE_TEXT.title}px ${SERIF}`],
  ];
  if (second) rows.push([second, PLATE_TEXT.line, `${PLATE_TEXT.line}px ${SERIF}`]);
  const total = rows.reduce((sum, [, size]) => sum + size * 1.3, 0);
  let y = (canvas.height - total) / 2;
  for (const [text, size, font] of rows) {
    ctx.font = font;
    const fitted = fitText(ctx, text, maxWidth);
    const centerY = y + (size * 1.3) / 2;
    if (style.engraved) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillText(fitted, canvas.width / 2, centerY + 2);
    }
    ctx.fillStyle = style.ink;
    ctx.fillText(fitted, canvas.width / 2, centerY);
    y += size * 1.3;
  }
  return canvas;
}

export const PLATE_ASPECT = PLATE_SIZE.width / PLATE_SIZE.height;
