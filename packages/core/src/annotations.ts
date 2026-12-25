import { compressCanvasToScreenshot, loadImageFromSrc } from './screenshot';
import type { ScreenshotItem } from './types';

export type AnnotationTool = 'rect' | 'arrow' | 'pen' | 'blur' | 'text' | 'crop';

export interface Point {
  x: number;
  y: number;
}

export interface RectShape {
  type: 'rect';
  color: string;
  lineWidth: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ArrowShape {
  type: 'arrow';
  color: string;
  lineWidth: number;
  start: Point;
  end: Point;
}

export interface PenShape {
  type: 'pen';
  color: string;
  lineWidth: number;
  points: Point[];
}

export interface BlurShape {
  type: 'blur';
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextShape {
  type: 'text';
  color: string;
  fontSize: number;
  x: number;
  y: number;
  text: string;
}

export type Annotation = RectShape | ArrowShape | PenShape | BlurShape | TextShape;

export function normalizeRect(start: Point, end: Point): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  start: Point,
  end: Point,
  color: string,
  lineWidth: number,
): void {
  const headLength = Math.max(12, lineWidth * 4);
  const angle = Math.atan2(end.y - start.y, end.x - start.x);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(end.x, end.y);
  ctx.lineTo(
    end.x - headLength * Math.cos(angle - Math.PI / 6),
    end.y - headLength * Math.sin(angle - Math.PI / 6),
  );
  ctx.lineTo(
    end.x - headLength * Math.cos(angle + Math.PI / 6),
    end.y - headLength * Math.sin(angle + Math.PI / 6),
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPixelatedBlur(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement,
  rect: { x: number; y: number; width: number; height: number },
): void {
  const x = Math.max(0, Math.round(rect.x));
  const y = Math.max(0, Math.round(rect.y));
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  if (w < 4 || h < 4) return;

  const pixelSize = Math.max(10, Math.round(Math.min(w, h) / 8));
  const smallW = Math.max(1, Math.ceil(w / pixelSize));
  const smallH = Math.max(1, Math.ceil(h / pixelSize));

  const temp = document.createElement('canvas');
  temp.width = smallW;
  temp.height = smallH;
  const tctx = temp.getContext('2d');
  if (!tctx) return;

  tctx.drawImage(source, x, y, w, h, 0, 0, smallW, smallH);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(temp, 0, 0, smallW, smallH, x, y, w, h);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

export function renderAnnotationsOnCanvas(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  annotations: Annotation[],
  draft?: Annotation | null,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

  const list = draft ? [...annotations, draft] : annotations;

  for (const item of list) {
    switch (item.type) {
      case 'blur':
        drawPixelatedBlur(ctx, image, item);
        break;
      case 'rect':
        ctx.save();
        ctx.strokeStyle = item.color;
        ctx.lineWidth = item.lineWidth;
        ctx.strokeRect(item.x, item.y, item.width, item.height);
        ctx.restore();
        break;
      case 'arrow':
        drawArrow(ctx, item.start, item.end, item.color, item.lineWidth);
        break;
      case 'pen':
        if (item.points.length < 2) break;
        ctx.save();
        ctx.strokeStyle = item.color;
        ctx.lineWidth = item.lineWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(item.points[0]!.x, item.points[0]!.y);
        for (let i = 1; i < item.points.length; i += 1) {
          ctx.lineTo(item.points[i]!.x, item.points[i]!.y);
        }
        ctx.stroke();
        ctx.restore();
        break;
      case 'text':
        if (!item.text.trim()) break;
        ctx.save();
        ctx.font = `600 ${item.fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.textBaseline = 'top';
        const metrics = ctx.measureText(item.text);
        const padX = 6;
        const padY = 4;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fillRect(
          item.x - padX,
          item.y - padY,
          metrics.width + padX * 2,
          item.fontSize + padY * 2,
        );
        ctx.fillStyle = item.color;
        ctx.fillText(item.text, item.x, item.y);
        ctx.restore();
        break;
    }
  }
}

export async function flattenAnnotationsToScreenshot(
  screenshot: ScreenshotItem,
  annotations: Annotation[],
): Promise<ScreenshotItem> {
  if (annotations.length === 0) return screenshot;

  const img = await loadImageFromSrc(screenshot.dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  renderAnnotationsOnCanvas(canvas, img, annotations);

  const base = screenshot.filename.replace(/\.[^.]+$/, '');
  return compressCanvasToScreenshot(canvas, base);
}
