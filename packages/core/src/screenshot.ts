import { domToPng } from 'modern-screenshot';
import { BUGDROP_CONSTANTS, type ScreenshotItem } from './types';

function nextId(): string {
  return `shot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function loadImageFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/png' | 'image/jpeg',
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode screenshot image'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality,
    );
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Unexpected FileReader result'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image blob'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Resizes and compresses a canvas to fit within max width (1920px) and max bytes (2 MB).
 * Prefers WebP for compact uploads, falling back to JPEG/PNG when needed.
 */
export async function compressCanvasToScreenshot(
  source: HTMLCanvasElement,
  filenameBase = 'screenshot',
): Promise<ScreenshotItem> {
  const maxWidth = BUGDROP_CONSTANTS.MAX_IMAGE_WIDTH;
  const maxBytes = BUGDROP_CONSTANTS.MAX_IMAGE_BYTES;

  let targetWidth = source.width;
  let targetHeight = source.height;
  if (targetWidth > maxWidth) {
    const ratio = maxWidth / targetWidth;
    targetWidth = maxWidth;
    targetHeight = Math.max(1, Math.round(targetHeight * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable');
  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

  let mimeType: ScreenshotItem['mimeType'] = 'image/webp';
  let quality = 0.8;
  let blob = await canvasToBlob(canvas, mimeType, quality);

  // Some older environments return PNG even if WebP is requested.
  if (blob.type === 'image/png' || blob.type === 'image/jpeg' || blob.type === 'image/webp') {
    mimeType = blob.type;
  }

  while (blob.size > maxBytes && quality > 0.4) {
    quality = Math.max(0.4, quality - 0.14);
    mimeType = blob.type === 'image/png' ? 'image/jpeg' : mimeType;
    blob = await canvasToBlob(canvas, mimeType, quality);
  }

  if (blob.size > maxBytes) {
    throw new Error('Screenshot exceeds 2 MB even after compression. Try cropping a smaller area.');
  }

  const ext = mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/webp' ? 'webp' : 'png';
  const dataUrl = await blobToDataUrl(blob);

  return {
    id: nextId(),
    filename: `${filenameBase}.${ext}`,
    mimeType,
    dataUrl,
    blob,
    width: targetWidth,
    height: targetHeight,
  };
}

export async function dataUrlToScreenshot(
  dataUrl: string,
  filenameBase = 'screenshot',
): Promise<ScreenshotItem> {
  const img = await loadImageFromSrc(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable');
  ctx.drawImage(img, 0, 0);
  return compressCanvasToScreenshot(canvas, filenameBase);
}

export async function fileToScreenshot(file: File): Promise<ScreenshotItem> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files (PNG, JPEG, WebP) are supported.');
  }
  const rawDataUrl = await blobToDataUrl(file);
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'upload';
  return dataUrlToScreenshot(rawDataUrl, baseName);
}

/**
 * Silently captures the current page DOM using `modern-screenshot`.
 * Elements with `data-bugdrop-ignore="true"` (such as the widget host itself) are excluded.
 */
export async function captureDomScreenshot(options?: {
  excludeSelector?: string;
}): Promise<ScreenshotItem> {
  if (typeof document === 'undefined') {
    throw new Error('DOM capture is only available in the browser.');
  }

  // Hide BugDrop hosts while capturing so no overlay/backdrop/button bleeds into the frame.
  const ignoredHosts = Array.from(
    document.querySelectorAll<HTMLElement>('[data-bugdrop-ignore="true"]'),
  );
  const previousDisplay = ignoredHosts.map((el) => el.style.display);
  for (const el of ignoredHosts) {
    el.style.display = 'none';
  }

  const bodyBg = getComputedStyle(document.body).backgroundColor;
  const htmlBg = getComputedStyle(document.documentElement).backgroundColor;
  const isTransparent = (color: string) =>
    !color || color === 'transparent' || color === 'rgba(0, 0, 0, 0)';
  const backgroundColor = !isTransparent(bodyBg)
    ? bodyBg
    : !isTransparent(htmlBg)
      ? htmlBg
      : '#ffffff';

  try {
    const dataUrl = await domToPng(document.body, {
      scale: Math.min(window.devicePixelRatio || 1, 2),
      width: document.documentElement.clientWidth,
      height: window.innerHeight,
      backgroundColor,
      style: {
        margin: '0',
        transform: `translateY(-${window.scrollY}px)`,
      },
      filter: (node) => {
        if (!(node instanceof Element)) return true;
        if (node.getAttribute('data-bugdrop-ignore') === 'true') return false;
        if (options?.excludeSelector && node.matches(options.excludeSelector)) return false;
        return true;
      },
    });

    return await dataUrlToScreenshot(dataUrl, 'page-capture');
  } finally {
    ignoredHosts.forEach((el, i) => {
      el.style.display = previousDisplay[i] ?? '';
    });
  }
}

/**
 * Converts a screen-capture error into a clear, actionable message for users.
 */
export function formatScreenCaptureError(err: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Screen capture requires HTTPS (or localhost). Use "Capture Page", "Select Area", or "Upload" instead.';
  }
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getDisplayMedia !== 'function'
  ) {
    return 'Screen capture is not supported in this browser. Use "Capture Page", "Select Area", or "Upload" instead.';
  }
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as { name?: unknown }).name);
    if (name === 'NotAllowedError' || name === 'AbortError') {
      return 'Screen capture was cancelled or permission was denied.';
    }
    if (name === 'SecurityError') {
      return 'Screen capture is blocked by this page’s security policy. Use "Capture Page" or "Upload" instead.';
    }
    if (name === 'NotFoundError' || name === 'NotReadableError') {
      return 'No screen or window could be captured right now. Try "Capture Page" or "Upload".';
    }
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return 'Screen capture failed. Try "Capture Page", "Select Area", or "Upload" instead.';
}

/**
 * Captures the screen/tab via the native browser `getDisplayMedia` API.
 * Useful when DOM capture hits cross-origin images, iframes, or WebGL canvases.
 */
export async function captureScreenScreenshot(): Promise<ScreenshotItem> {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    throw new Error('Screen capture requires HTTPS (or localhost).');
  }
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getDisplayMedia !== 'function'
  ) {
    throw new Error('Screen capture is not supported in this browser.');
  }

  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { preferCurrentTab: true } as MediaTrackConstraints,
    audio: false,
  });

  try {
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    await video.play();

    // Give the compositor one frame to settle.
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    return await compressCanvasToScreenshot(canvas, 'screen-capture');
  } finally {
    stream.getTracks().forEach((track) => track.stop());
  }
}

export async function cropScreenshot(
  screenshot: ScreenshotItem,
  rect: { x: number; y: number; width: number; height: number },
): Promise<ScreenshotItem> {
  const img = await loadImageFromSrc(screenshot.dataUrl);
  const x = Math.max(0, Math.round(rect.x));
  const y = Math.max(0, Math.round(rect.y));
  const width = Math.max(1, Math.min(Math.round(rect.width), img.naturalWidth - x));
  const height = Math.max(1, Math.min(Math.round(rect.height), img.naturalHeight - y));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable');
  ctx.drawImage(img, x, y, width, height, 0, 0, width, height);

  const base = screenshot.filename.replace(/\.[^.]+$/, '');
  return compressCanvasToScreenshot(canvas, base);
}
