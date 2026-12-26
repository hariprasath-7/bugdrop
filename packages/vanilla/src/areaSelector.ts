import { normalizeRect, type Point } from '@bugdrop-js/core';
import { el } from './dom';

export function createAreaSelector(params: {
  onSelect: (rect: { x: number; y: number; width: number; height: number }) => void;
  onCancel: () => void;
}): HTMLElement {
  let start: Point | null = null;
  let current: Point | null = null;

  const overlay = el('div', {
    className: 'bd-area-overlay',
    'data-bugdrop-ignore': 'true',
    role: 'application',
    'aria-label': 'Select screenshot area',
    tabindex: '0',
  });

  const banner = el('div', {
    className: 'bd-area-banner',
    textContent: 'Drag to select an area to capture · Press Esc to cancel',
  });
  const selBox = el('div', { className: 'bd-area-selection' });
  selBox.style.display = 'none';

  overlay.append(banner, selBox);

  const updateBox = () => {
    if (!start || !current) {
      selBox.style.display = 'none';
      return;
    }
    const r = normalizeRect(start, current);
    if (r.width <= 2 || r.height <= 2) {
      selBox.style.display = 'none';
      return;
    }
    selBox.style.display = 'block';
    selBox.style.left = `${r.x}px`;
    selBox.style.top = `${r.y}px`;
    selBox.style.width = `${r.width}px`;
    selBox.style.height = `${r.height}px`;
  };

  overlay.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    window.getSelection()?.removeAllRanges();
    overlay.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY };
    current = start;
    updateBox();
  });

  overlay.addEventListener('pointermove', (e) => {
    if (!start) return;
    current = { x: e.clientX, y: e.clientY };
    updateBox();
  });

  overlay.addEventListener('pointerup', () => {
    if (!start || !current) return;
    const rect = normalizeRect(start, current);
    start = null;
    current = null;
    updateBox();
    if (rect.width >= 16 && rect.height >= 16) {
      params.onSelect(rect);
    }
  });

  overlay.addEventListener('dragstart', (e) => e.preventDefault());
  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') params.onCancel();
  });

  return overlay;
}
