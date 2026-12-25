'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  cropScreenshot,
  flattenAnnotationsToScreenshot,
  loadImageFromSrc,
  normalizeRect,
  renderAnnotationsOnCanvas,
  type Annotation,
  type AnnotationTool,
  type Point,
  type ScreenshotItem,
} from '@bugdrop-js/core';

interface AnnotationEditorProps {
  screenshot: ScreenshotItem;
  onSave: (updated: ScreenshotItem) => void;
  onCancel: () => void;
}

const COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#ffffff', '#0f172a'];

const TOOLS: Array<{ id: AnnotationTool; label: string }> = [
  { id: 'rect', label: 'Box' },
  { id: 'arrow', label: 'Arrow' },
  { id: 'pen', label: 'Draw' },
  { id: 'blur', label: 'Blur' },
  { id: 'text', label: 'Text' },
  { id: 'crop', label: 'Crop' },
];

export function AnnotationEditor({ screenshot, onSave, onCancel }: AnnotationEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);

  const [currentShot, setCurrentShot] = useState<ScreenshotItem>(screenshot);
  const [tool, setTool] = useState<AnnotationTool>('rect');
  const [color, setColor] = useState<string>('#ef4444');
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [draft, setDraft] = useState<Annotation | null>(null);
  const [cropRect, setCropRect] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [startPoint, setStartPoint] = useState<Point | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [textDraft, setTextDraft] = useState<{ point: Point; value: string } | null>(null);

  const redraw = useCallback(
    (nextAnnotations: Annotation[], nextDraft?: Annotation | null) => {
      const canvas = canvasRef.current;
      const image = imageRef.current;
      if (!canvas || !image) return;
      renderAnnotationsOnCanvas(canvas, image, nextAnnotations, nextDraft);
    },
    [],
  );

  useEffect(() => {
    let active = true;
    loadImageFromSrc(currentShot.dataUrl)
      .then((img) => {
        if (!active) return;
        imageRef.current = img;
        const canvas = canvasRef.current;
        if (canvas) {
          canvas.width = img.naturalWidth || img.width;
          canvas.height = img.naturalHeight || img.height;
          renderAnnotationsOnCanvas(canvas, img, annotations);
        }
      })
      .catch(() => {
        if (active) setError('Could not load screenshot for editing.');
      });
    return () => {
      active = false;
    };
    // Redraw whenever the base screenshot changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentShot.dataUrl]);

  useEffect(() => {
    redraw(annotations, draft);
  }, [annotations, draft, redraw]);

  const getCanvasPoint = (e: ReactPointerEvent<HTMLCanvasElement>): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: Math.max(0, Math.min(canvas.width, (e.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(canvas.height, (e.clientY - rect.top) * scaleY)),
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if (!pt) return;

    if (tool === 'text') {
      setTextDraft({ point: pt, value: '' });
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setStartPoint(pt);

    const lineWidth = Math.max(3, Math.round((canvasRef.current?.width ?? 1000) / 300));
    if (tool === 'pen') {
      setDraft({ type: 'pen', color, lineWidth, points: [pt] });
    } else if (tool === 'crop') {
      setCropRect({ x: pt.x, y: pt.y, width: 0, height: 0 });
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!startPoint) return;
    const pt = getCanvasPoint(e);
    if (!pt) return;

    const lineWidth = Math.max(3, Math.round((canvasRef.current?.width ?? 1000) / 300));

    if (tool === 'crop') {
      setCropRect(normalizeRect(startPoint, pt));
      return;
    }

    if (tool === 'rect') {
      setDraft({ type: 'rect', color, lineWidth, ...normalizeRect(startPoint, pt) });
    } else if (tool === 'arrow') {
      setDraft({ type: 'arrow', color, lineWidth, start: startPoint, end: pt });
    } else if (tool === 'blur') {
      setDraft({ type: 'blur', ...normalizeRect(startPoint, pt) });
    } else if (tool === 'pen') {
      setDraft((prev) =>
        prev && prev.type === 'pen' ? { ...prev, points: [...prev.points, pt] } : prev,
      );
    }
  };

  const handlePointerUp = () => {
    if (!startPoint) return;
    setStartPoint(null);
    if (tool === 'crop') return;
    if (draft) {
      setAnnotations((prev) => [...prev, draft]);
      setDraft(null);
    }
  };

  const commitText = () => {
    if (!textDraft || !textDraft.value.trim()) {
      setTextDraft(null);
      return;
    }
    const fontSize = Math.max(18, Math.round((canvasRef.current?.width ?? 1000) / 48));
    setAnnotations((prev) => [
      ...prev,
      {
        type: 'text',
        color,
        fontSize,
        x: textDraft.point.x,
        y: textDraft.point.y,
        text: textDraft.value.trim(),
      },
    ]);
    setTextDraft(null);
  };

  const applyCrop = async () => {
    if (!cropRect || cropRect.width < 12 || cropRect.height < 12) return;
    setSaving(true);
    setError(null);
    try {
      const flattened =
        annotations.length > 0
          ? await flattenAnnotationsToScreenshot(currentShot, annotations)
          : currentShot;
      const cropped = await cropScreenshot(flattened, cropRect);
      setCurrentShot(cropped);
      setAnnotations([]);
      setCropRect(null);
      setTool('rect');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to crop screenshot.');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const result = await flattenAnnotationsToScreenshot(currentShot, annotations);
      onSave(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save annotated screenshot.');
    } finally {
      setSaving(false);
    }
  };

  const getCropOverlayStyle = () => {
    const canvas = canvasRef.current;
    if (!canvas || !cropRect || cropRect.width < 2 || cropRect.height < 2) return null;
    const rect = canvas.getBoundingClientRect();
    const stageRect = canvas.parentElement?.getBoundingClientRect();
    if (!stageRect) return null;
    const scaleX = rect.width / canvas.width;
    const scaleY = rect.height / canvas.height;
    return {
      left: rect.left - stageRect.left + cropRect.x * scaleX,
      top: rect.top - stageRect.top + cropRect.y * scaleY,
      width: cropRect.width * scaleX,
      height: cropRect.height * scaleY,
    };
  };

  const cropStyle = getCropOverlayStyle();

  return (
    <div className="bd-backdrop" role="dialog" aria-modal="true" aria-label="Annotate screenshot">
      <div className="bd-dialog bd-dialog--wide">
        <div className="bd-header">
          <div className="bd-title-wrap">
            <h2 className="bd-heading">Annotate Screenshot</h2>
          </div>
          <button type="button" className="bd-icon-btn" onClick={onCancel} aria-label="Close editor">
            ✕
          </button>
        </div>

        <div className="bd-editor-toolbar">
          <div className="bd-editor-group">
            {TOOLS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`bd-btn bd-btn--sm ${tool === item.id ? 'bd-btn--active' : ''}`}
                onClick={() => {
                  setTool(item.id);
                  if (item.id !== 'crop') setCropRect(null);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="bd-editor-group">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                className={`bd-swatch ${color === c ? 'bd-swatch--active' : ''}`}
                style={{ backgroundColor: c }}
                onClick={() => setColor(c)}
              />
            ))}
            <button
              type="button"
              className="bd-btn bd-btn--sm"
              disabled={annotations.length === 0}
              onClick={() => setAnnotations((prev) => prev.slice(0, -1))}
            >
              Undo
            </button>
            <button
              type="button"
              className="bd-btn bd-btn--sm"
              disabled={annotations.length === 0}
              onClick={() => setAnnotations([])}
            >
              Clear
            </button>
          </div>
        </div>

        {error && (
          <div style={{ padding: '10px 14px 0' }}>
            <div className="bd-alert bd-alert--error">{error}</div>
          </div>
        )}

        {tool === 'crop' && cropRect && cropRect.width >= 12 && cropRect.height >= 12 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '8px 14px',
              borderBottom: '1px solid var(--bd-border)',
              background: 'var(--bd-bg)',
            }}
          >
            <span className="bd-hint">
              Crop area selected ({Math.round(cropRect.width)}×{Math.round(cropRect.height)} px)
            </span>
            <div className="bd-editor-group">
              <button type="button" className="bd-btn bd-btn--sm" onClick={() => setCropRect(null)}>
                Reset
              </button>
              <button
                type="button"
                className="bd-btn bd-btn--sm bd-btn--primary"
                disabled={saving}
                onClick={applyCrop}
              >
                Apply Crop
              </button>
            </div>
          </div>
        )}

        {textDraft && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 14px',
              borderBottom: '1px solid var(--bd-border)',
              background: 'var(--bd-bg)',
            }}
          >
            <input
              type="text"
              autoFocus
              className="bd-input"
              placeholder="Enter callout label..."
              value={textDraft.value}
              onChange={(e) => setTextDraft({ ...textDraft, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitText();
                if (e.key === 'Escape') setTextDraft(null);
              }}
            />
            <button type="button" className="bd-btn bd-btn--sm bd-btn--primary" onClick={commitText}>
              Place
            </button>
            <button type="button" className="bd-btn bd-btn--sm" onClick={() => setTextDraft(null)}>
              Cancel
            </button>
          </div>
        )}

        <div className="bd-canvas-stage">
          <canvas
            ref={canvasRef}
            className="bd-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />
          {cropStyle && <div className="bd-crop-box" style={cropStyle} />}
        </div>

        <div className="bd-footer">
          <span className="bd-hint">
            Tip: Use <strong>Blur</strong> to redact emails, tokens, or personal details.
          </span>
          <div className="bd-editor-group">
            <button type="button" className="bd-btn" onClick={onCancel} disabled={saving}>
              Cancel
            </button>
            <button
              type="button"
              className="bd-btn bd-btn--primary"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? 'Saving…' : 'Save Screenshot'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
