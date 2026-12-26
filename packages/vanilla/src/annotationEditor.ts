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
import { el } from './dom';

const COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#ffffff', '#0f172a'];
const TOOLS: Array<{ id: AnnotationTool; label: string }> = [
  { id: 'rect', label: 'Box' },
  { id: 'arrow', label: 'Arrow' },
  { id: 'pen', label: 'Draw' },
  { id: 'blur', label: 'Blur' },
  { id: 'text', label: 'Text' },
  { id: 'crop', label: 'Crop' },
];

export function createAnnotationEditor(params: {
  screenshot: ScreenshotItem;
  onSave: (updated: ScreenshotItem) => void;
  onCancel: () => void;
}): HTMLElement {
  let currentShot = params.screenshot;
  let image: HTMLImageElement | null = null;
  let tool: AnnotationTool = 'rect';
  let color = '#ef4444';
  let annotations: Annotation[] = [];
  let draft: Annotation | null = null;
  let cropRect: { x: number; y: number; width: number; height: number } | null = null;
  let startPoint: Point | null = null;
  let saving = false;

  const backdrop = el('div', {
    className: 'bd-backdrop',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': 'Annotate screenshot',
  });
  const dialog = el('div', { className: 'bd-dialog bd-dialog--wide' });

  const closeBtn = el('button', {
    type: 'button',
    className: 'bd-icon-btn',
    'aria-label': 'Close editor',
    textContent: '✕',
  });
  closeBtn.addEventListener('click', params.onCancel);

  const header = el('div', { className: 'bd-header' }, [
    el('div', { className: 'bd-title-wrap' }, [
      el('h2', { className: 'bd-heading', textContent: 'Annotate Screenshot' }),
    ]),
    closeBtn,
  ]);

  const errorBanner = el('div', { className: 'bd-alert bd-alert--error' });
  const errorWrap = el('div', {}, [errorBanner]);
  errorWrap.style.padding = '10px 14px 0';
  errorWrap.style.display = 'none';

  const setError = (msg: string | null) => {
    if (!msg) {
      errorWrap.style.display = 'none';
      return;
    }
    errorBanner.textContent = msg;
    errorWrap.style.display = 'block';
  };

  const canvas = el('canvas', { className: 'bd-canvas' });
  const cropBox = el('div', { className: 'bd-crop-box' });
  cropBox.style.display = 'none';

  const stage = el('div', { className: 'bd-canvas-stage' }, [canvas, cropBox]);

  const cropBar = el('div', {});
  cropBar.style.display = 'none';
  cropBar.style.alignItems = 'center';
  cropBar.style.justifyContent = 'space-between';
  cropBar.style.gap = '8px';
  cropBar.style.padding = '8px 14px';
  cropBar.style.borderBottom = '1px solid var(--bd-border)';
  cropBar.style.background = 'var(--bd-bg)';
  const cropInfo = el('span', { className: 'bd-hint' });
  const cropResetBtn = el('button', {
    type: 'button',
    className: 'bd-btn bd-btn--sm',
    textContent: 'Reset',
  });
  const cropApplyBtn = el('button', {
    type: 'button',
    className: 'bd-btn bd-btn--sm bd-btn--primary',
    textContent: 'Apply Crop',
  });
  cropBar.append(cropInfo, el('div', { className: 'bd-editor-group' }, [cropResetBtn, cropApplyBtn]));

  const textBar = el('div', {});
  textBar.style.display = 'none';
  textBar.style.alignItems = 'center';
  textBar.style.gap = '8px';
  textBar.style.padding = '8px 14px';
  textBar.style.borderBottom = '1px solid var(--bd-border)';
  textBar.style.background = 'var(--bd-bg)';
  const textInput = el('input', {
    type: 'text',
    className: 'bd-input',
    placeholder: 'Enter callout label…',
  });
  const textPlaceBtn = el('button', {
    type: 'button',
    className: 'bd-btn bd-btn--sm bd-btn--primary',
    textContent: 'Place',
  });
  const textCancelBtn = el('button', {
    type: 'button',
    className: 'bd-btn bd-btn--sm',
    textContent: 'Cancel',
  });
  textBar.append(textInput, textPlaceBtn, textCancelBtn);
  let pendingTextPoint: Point | null = null;

  const toolButtons = new Map<AnnotationTool, HTMLButtonElement>();
  const swatchButtons = new Map<string, HTMLButtonElement>();

  const undoBtn = el('button', {
    type: 'button',
    className: 'bd-btn bd-btn--sm',
    textContent: 'Undo',
  });
  const clearBtn = el('button', {
    type: 'button',
    className: 'bd-btn bd-btn--sm',
    textContent: 'Clear',
  });

  const syncButtons = () => {
    for (const [id, btn] of toolButtons) {
      btn.classList.toggle('bd-btn--active', tool === id);
    }
    for (const [c, btn] of swatchButtons) {
      btn.classList.toggle('bd-swatch--active', color === c);
    }
    undoBtn.disabled = annotations.length === 0;
    clearBtn.disabled = annotations.length === 0;
  };

  const updateCropOverlay = () => {
    if (!cropRect || cropRect.width < 2 || cropRect.height < 2) {
      cropBox.style.display = 'none';
      cropBar.style.display = 'none';
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    if (rect.width === 0 || canvas.width === 0) return;
    const scaleX = rect.width / canvas.width;
    const scaleY = rect.height / canvas.height;
    cropBox.style.display = 'block';
    cropBox.style.left = `${rect.left - stageRect.left + cropRect.x * scaleX}px`;
    cropBox.style.top = `${rect.top - stageRect.top + cropRect.y * scaleY}px`;
    cropBox.style.width = `${cropRect.width * scaleX}px`;
    cropBox.style.height = `${cropRect.height * scaleY}px`;
    if (tool === 'crop' && cropRect.width >= 12 && cropRect.height >= 12) {
      cropInfo.textContent = `Crop area selected (${Math.round(cropRect.width)}×${Math.round(cropRect.height)} px)`;
      cropBar.style.display = 'flex';
    } else {
      cropBar.style.display = 'none';
    }
  };

  const redraw = () => {
    if (!image) return;
    renderAnnotationsOnCanvas(canvas, image, annotations, draft);
    updateCropOverlay();
    syncButtons();
  };

  const loadBaseImage = async () => {
    try {
      const img = await loadImageFromSrc(currentShot.dataUrl);
      image = img;
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      redraw();
    } catch {
      setError('Could not load screenshot for editing.');
    }
  };

  const toolGroup = el('div', { className: 'bd-editor-group' });
  for (const t of TOOLS) {
    const btn = el('button', {
      type: 'button',
      className: 'bd-btn bd-btn--sm',
      textContent: t.label,
    });
    btn.addEventListener('click', () => {
      tool = t.id;
      if (tool !== 'crop') cropRect = null;
      redraw();
    });
    toolButtons.set(t.id, btn);
    toolGroup.appendChild(btn);
  }

  const colorGroup = el('div', { className: 'bd-editor-group' });
  for (const c of COLORS) {
    const btn = el('button', {
      type: 'button',
      className: 'bd-swatch',
      'aria-label': `Color ${c}`,
    });
    btn.style.backgroundColor = c;
    btn.addEventListener('click', () => {
      color = c;
      syncButtons();
    });
    swatchButtons.set(c, btn);
    colorGroup.appendChild(btn);
  }

  undoBtn.addEventListener('click', () => {
    annotations = annotations.slice(0, -1);
    redraw();
  });
  clearBtn.addEventListener('click', () => {
    annotations = [];
    redraw();
  });
  colorGroup.append(undoBtn, clearBtn);

  const toolbar = el('div', { className: 'bd-editor-toolbar' }, [toolGroup, colorGroup]);

  const getPoint = (e: PointerEvent): Point => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: Math.max(0, Math.min(canvas.width, (e.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(canvas.height, (e.clientY - rect.top) * scaleY)),
    };
  };

  canvas.addEventListener('pointerdown', (e) => {
    const pt = getPoint(e);
    if (tool === 'text') {
      pendingTextPoint = pt;
      textInput.value = '';
      textBar.style.display = 'flex';
      textInput.focus();
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    startPoint = pt;
    const lineWidth = Math.max(3, Math.round((canvas.width || 1000) / 300));
    if (tool === 'pen') {
      draft = { type: 'pen', color, lineWidth, points: [pt] };
    } else if (tool === 'crop') {
      cropRect = { x: pt.x, y: pt.y, width: 0, height: 0 };
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!startPoint) return;
    const pt = getPoint(e);
    const lineWidth = Math.max(3, Math.round((canvas.width || 1000) / 300));
    if (tool === 'crop') {
      cropRect = normalizeRect(startPoint, pt);
      updateCropOverlay();
      return;
    }
    if (tool === 'rect') {
      draft = { type: 'rect', color, lineWidth, ...normalizeRect(startPoint, pt) };
    } else if (tool === 'arrow') {
      draft = { type: 'arrow', color, lineWidth, start: startPoint, end: pt };
    } else if (tool === 'blur') {
      draft = { type: 'blur', ...normalizeRect(startPoint, pt) };
    } else if (tool === 'pen' && draft?.type === 'pen') {
      draft = { ...draft, points: [...draft.points, pt] };
    }
    redraw();
  });

  const finishDraw = () => {
    if (!startPoint) return;
    startPoint = null;
    if (tool === 'crop') return;
    if (draft) {
      annotations = [...annotations, draft];
      draft = null;
      redraw();
    }
  };
  canvas.addEventListener('pointerup', finishDraw);
  canvas.addEventListener('pointercancel', finishDraw);

  const commitText = () => {
    const val = textInput.value.trim();
    if (pendingTextPoint && val) {
      const fontSize = Math.max(18, Math.round((canvas.width || 1000) / 48));
      annotations = [
        ...annotations,
        { type: 'text', color, fontSize, x: pendingTextPoint.x, y: pendingTextPoint.y, text: val },
      ];
    }
    pendingTextPoint = null;
    textBar.style.display = 'none';
    redraw();
  };
  textPlaceBtn.addEventListener('click', commitText);
  textCancelBtn.addEventListener('click', () => {
    pendingTextPoint = null;
    textBar.style.display = 'none';
  });
  textInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') commitText();
    if (e.key === 'Escape') {
      pendingTextPoint = null;
      textBar.style.display = 'none';
    }
  });

  cropResetBtn.addEventListener('click', () => {
    cropRect = null;
    updateCropOverlay();
  });

  cropApplyBtn.addEventListener('click', async () => {
    if (!cropRect || cropRect.width < 12 || cropRect.height < 12 || saving) return;
    saving = true;
    setError(null);
    try {
      const flattened =
        annotations.length > 0
          ? await flattenAnnotationsToScreenshot(currentShot, annotations)
          : currentShot;
      currentShot = await cropScreenshot(flattened, cropRect);
      annotations = [];
      cropRect = null;
      tool = 'rect';
      await loadBaseImage();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to crop screenshot.');
    } finally {
      saving = false;
    }
  });

  const cancelBtn = el('button', {
    type: 'button',
    className: 'bd-btn',
    textContent: 'Cancel',
  });
  cancelBtn.addEventListener('click', params.onCancel);

  const saveBtn = el('button', {
    type: 'button',
    className: 'bd-btn bd-btn--primary',
    textContent: 'Save Screenshot',
  });
  saveBtn.addEventListener('click', async () => {
    if (saving) return;
    saving = true;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving…';
    setError(null);
    try {
      const updated = await flattenAnnotationsToScreenshot(currentShot, annotations);
      params.onSave(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save annotated screenshot.');
      saving = false;
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save Screenshot';
    }
  });

  const footer = el('div', { className: 'bd-footer' }, [
    el('span', { className: 'bd-hint', textContent: 'Tip: Use Blur to redact emails or tokens.' }),
    el('div', { className: 'bd-editor-group' }, [cancelBtn, saveBtn]),
  ]);

  dialog.append(header, toolbar, errorWrap, cropBar, textBar, stage, footer);
  backdrop.appendChild(dialog);

  syncButtons();
  void loadBaseImage();
  return backdrop;
}
