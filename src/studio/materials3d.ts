import { fractalNoise, heightToNormalCanvas, seededRandom, valueNoise } from './textures';

/** Procedural texture canvases for the showcase rooms, each drawn once and reused. */

const SIZE = 256;
const RGBA = 4;
const BYTE = 255;
const cache = new Map<string, HTMLCanvasElement>();

function memo(key: string, draw: () => HTMLCanvasElement): HTMLCanvasElement {
  let canvas = cache.get(key);
  if (!canvas) {
    canvas = draw();
    cache.set(key, canvas);
  }
  return canvas;
}

function blank(width = SIZE, height = width): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')!];
}

function rgb(hex: number): [number, number, number] {
  return [(hex >> 16) & BYTE, (hex >> 8) & BYTE, hex & BYTE];
}

/** Fills each pixel with a color mixed between two by a 0..1 function. */
function shaded(size: number, from: number, to: number, amount: (x: number, y: number) => number) {
  const [canvas, ctx] = blank(size);
  const image = ctx.createImageData(size, size);
  const a = rgb(from);
  const b = rgb(to);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = Math.max(0, Math.min(1, amount(x, y)));
      const i = (y * size + x) * RGBA;
      for (let c = 0; c < 3; c++) image.data[i + c] = a[c] + (b[c] - a[c]) * t;
      image.data[i + 3] = BYTE;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export function checkerCanvas(light: string, dark: string): HTMLCanvasElement {
  return memo(`checker:${light}:${dark}`, () => {
    const [canvas, ctx] = blank();
    const half = SIZE / 2;
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, half, half);
    ctx.fillRect(half, half, half, half);
    return canvas;
  });
}

const CORK = { light: 0xc9a06a, dark: 0x8a5f33, scale: 3, speckle: 0.12 };

export function corkCanvas(): HTMLCanvasElement {
  return memo('cork', () => {
    const random = seededRandom(CORK.scale);
    return shaded(SIZE, CORK.light, CORK.dark, (x, y) => {
      const blotch = fractalNoise(x / 9, y / 9, 3, 3);
      return blotch * 0.7 + (random() < CORK.speckle ? 0.6 : 0) * random();
    });
  });
}

export function corkNormalCanvas(): HTMLCanvasElement {
  return memo('cork-normal', () => heightToNormalCanvas(SIZE, 3, (x, y) => fractalNoise(x / 3, y / 3, 11, 3)));
}

export function marbleCanvas(base: number, vein: number): HTMLCanvasElement {
  return memo(`marble:${base}:${vein}`, () =>
    shaded(SIZE, base, vein, (x, y) => {
      const turbulence = fractalNoise(x / 40, y / 40, 21, 5) * 8;
      const line = Math.abs(Math.sin((x + y) / 28 + turbulence));
      return Math.pow(1 - line, 6) * 0.9 + fractalNoise(x / 12, y / 12, 5, 3) * 0.12;
    }),
  );
}

const BRICK = { rows: 8, perRow: 4, mortar: 3 };

export function brickCanvas(): HTMLCanvasElement {
  return memo('brick', () => {
    const [canvas, ctx] = blank();
    const rowHeight = SIZE / BRICK.rows;
    const brickWidth = SIZE / BRICK.perRow;
    const random = seededRandom(5);
    ctx.fillStyle = '#d8ccb8';
    ctx.fillRect(0, 0, SIZE, SIZE);
    for (let row = 0; row < BRICK.rows; row++) {
      const shift = row % 2 === 0 ? 0 : brickWidth / 2;
      for (let col = -1; col <= BRICK.perRow; col++) {
        const shade = 0.75 + random() * 0.35;
        ctx.fillStyle = `rgb(${160 * shade}, ${78 * shade}, ${56 * shade})`;
        ctx.fillRect(
          col * brickWidth + shift + BRICK.mortar / 2,
          row * rowHeight + BRICK.mortar / 2,
          brickWidth - BRICK.mortar,
          rowHeight - BRICK.mortar,
        );
      }
    }
    return canvas;
  });
}

export function brickNormalCanvas(): HTMLCanvasElement {
  return memo('brick-normal', () => {
    const rowHeight = SIZE / BRICK.rows;
    const brickWidth = SIZE / BRICK.perRow;
    return heightToNormalCanvas(SIZE, 4, (x, y) => {
      const row = Math.floor(y / rowHeight);
      const shift = row % 2 === 0 ? 0 : brickWidth / 2;
      const inRow = y % rowHeight;
      const inBrick = (x - shift + SIZE) % brickWidth;
      const edge = Math.min(inRow, rowHeight - inRow, inBrick, brickWidth - inBrick);
      return (edge < BRICK.mortar ? 0 : 1) + fractalNoise(x / 6, y / 6, 2, 2) * 0.2;
    });
  });
}

export function woodGrainCanvas(light: number, dark: number): HTMLCanvasElement {
  return memo(`wood:${light}:${dark}`, () =>
    shaded(SIZE, light, dark, (x, y) => {
      const warp = fractalNoise(x / 60, y / 8, 31, 3) * 6;
      return (Math.sin(y / 3 + warp) * 0.5 + 0.5) * 0.5 + fractalNoise(x / 30, y / 2, 7, 2) * 0.3;
    }),
  );
}

export function brushedNormalCanvas(): HTMLCanvasElement {
  return memo('brushed', () => {
    const random = seededRandom(17);
    const rows = Array.from({ length: SIZE }, () => random());
    return heightToNormalCanvas(SIZE, 0.6, (_, y) => rows[y]);
  });
}

export function stripesCanvas(colors: string[]): HTMLCanvasElement {
  return memo(`stripes:${colors.join()}`, () => {
    const [canvas, ctx] = blank();
    const band = SIZE / colors.length / 2;
    ctx.translate(SIZE / 2, SIZE / 2);
    ctx.rotate(Math.PI / 4);
    for (let i = -colors.length * 4; i < colors.length * 4; i++) {
      ctx.fillStyle = colors[(i + colors.length * 4) % colors.length];
      ctx.fillRect(i * band, -SIZE, band, SIZE * 2);
    }
    return canvas;
  });
}

const DAMASK = { cells: 4 };

export function damaskCanvas(base: number, pattern: number): HTMLCanvasElement {
  return memo(`damask:${base}:${pattern}`, () => {
    const cell = SIZE / DAMASK.cells;
    return shaded(SIZE, base, pattern, (x, y) => {
      const u = ((x % cell) / cell - 0.5) * 2;
      const v = ((y % cell) / cell - 0.5) * 2;
      const petal = Math.abs(Math.sin(Math.atan2(v, u) * 3)) * 0.5 + 0.2;
      const r = Math.hypot(u, v * 1.4);
      return r < petal ? 0.55 : r > 0.92 && r < 0.98 ? 0.4 : 0;
    });
  });
}

/** Repeating beads and scrolls for carved gold frames and mouldings. */
export function ornamentNormalCanvas(): HTMLCanvasElement {
  return memo('ornament', () =>
    heightToNormalCanvas(SIZE, 5, (x, y) => {
      const u = (x / SIZE) * Math.PI * 8;
      const v = (y / SIZE) * Math.PI * 8;
      const beads = Math.max(0, Math.sin(u) * Math.sin(v));
      const scroll = Math.max(0, Math.sin(u * 0.5 + Math.sin(v * 0.5) * 2));
      return beads * 0.6 + scroll * 0.4;
    }),
  );
}

export function weaveNormalCanvas(threads: number): HTMLCanvasElement {
  return memo(`weave:${threads}`, () => {
    const period = SIZE / threads;
    return heightToNormalCanvas(SIZE, 2.2, (x, y) => {
      const u = Math.sin((x / period) * Math.PI * 2);
      const v = Math.sin((y / period) * Math.PI * 2);
      return Math.floor(x / period + y / period) % 2 === 0 ? Math.abs(u) : Math.abs(v);
    });
  });
}

export function grainNormalCanvas(scale: number, strength: number): HTMLCanvasElement {
  return memo(`grain:${scale}:${strength}`, () =>
    heightToNormalCanvas(SIZE, strength, (x, y) => fractalNoise(x / scale, y / scale, 7, 4)),
  );
}

export function tileNormalCanvas(grout: number): HTMLCanvasElement {
  return memo(`tile:${grout}`, () =>
    heightToNormalCanvas(SIZE, 3, (x, y) => {
      const edge = Math.min(x, y, SIZE - x, SIZE - y);
      return edge < grout ? 0 : 1;
    }),
  );
}

export function concreteCanvas(): HTMLCanvasElement {
  return memo('concrete', () =>
    shaded(SIZE, 0xa9a7a2, 0x8c8a86, (x, y) => fractalNoise(x / 20, y / 20, 13, 4) + valueNoise(x, y, 3) * 0.15),
  );
}
