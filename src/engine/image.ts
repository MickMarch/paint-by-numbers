export interface SourceImage {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  /** Downscaled source, same size as the puzzle, for the "original" view. */
  canvas: HTMLCanvasElement;
}

/** Decodes an image file and scales it so the long side is at most maxSide pixels. */
export async function loadSourceImage(file: Blob, maxSide: number): Promise<SourceImage> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    return { width, height, rgba, canvas };
  } finally {
    bitmap.close();
  }
}
