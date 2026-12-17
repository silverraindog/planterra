/**
 * Client-side image compression and thumbnail generation utility.
 * Optimizes photos captured from mobile/web cameras or file uploads so they
 * fit efficiently in SQLite and local storage without exceeding quota.
 */

export interface CompressedImageResult {
  dataUrl: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  originalSizeBytes?: number;
}

export interface CompressOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  mimeType?: 'image/jpeg' | 'image/webp';
  thumbnailMaxDim?: number;
  thumbMaxWidth?: number;
  thumbMaxHeight?: number;
  generateThumbnail?: boolean;
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for processing.'));
    img.src = source;
  });
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file into data URL.'));
    reader.readAsDataURL(file);
  });
}

function drawScaled(
  img: HTMLImageElement,
  maxW: number,
  maxH: number,
  quality: number,
  mimeType: string
): { dataUrl: string; width: number; height: number; sizeBytes: number } {
  let { naturalWidth: w, naturalHeight: h } = img;
  if (!w || !h) {
    w = img.width || 800;
    h = img.height || 600;
  }

  const ratio = Math.min(maxW / w, maxH / h, 1);
  const targetW = Math.max(1, Math.round(w * ratio));
  const targetH = Math.max(1, Math.round(h * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  // Smooth downsampling
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const dataUrl = canvas.toDataURL(mimeType, quality);
  // Approximate base64 payload size in bytes
  const base64Len = dataUrl.length - (dataUrl.indexOf(',') + 1);
  const sizeBytes = Math.round((base64Len * 3) / 4);

  return { dataUrl, width: targetW, height: targetH, sizeBytes };
}

/**
 * Compresses an image (from a File, Blob, or existing data URL) to a lightweight
 * standard resolution suitable for project documentation and mobile networks.
 */
export async function compressImage(
  input: File | Blob | string,
  options?: CompressOptions
): Promise<CompressedImageResult> {
  const maxW = options?.maxWidth ?? 1280;
  const maxH = options?.maxHeight ?? 1280;
  const quality = options?.quality ?? 0.82;
  const mimeType = options?.mimeType ?? 'image/jpeg';
  const thumbMax = options?.thumbnailMaxDim ?? options?.thumbMaxWidth ?? 240;

  let originalDataUrl: string;
  let originalSizeBytes: number | undefined;

  if (typeof input === 'string') {
    originalDataUrl = input;
    const commaIdx = input.indexOf(',');
    if (commaIdx >= 0) {
      originalSizeBytes = Math.round(((input.length - commaIdx - 1) * 3) / 4);
    }
  } else {
    originalSizeBytes = input.size;
    originalDataUrl = await fileToDataUrl(input);
  }

  const img = await loadImage(originalDataUrl);

  const main = drawScaled(img, maxW, maxH, quality, mimeType);
  const thumb = drawScaled(img, thumbMax, thumbMax, 0.75, mimeType);

  return {
    dataUrl: main.dataUrl,
    thumbnailUrl: thumb.dataUrl,
    width: main.width,
    height: main.height,
    sizeBytes: main.sizeBytes,
    originalSizeBytes,
  };
}

/**
 * Format bytes into readable string (e.g. 84 KB)
 */
export function formatBytes(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
