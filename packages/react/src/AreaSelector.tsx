'use client';

import { useState, type PointerEvent as ReactPointerEvent } from 'react';
import { normalizeRect, type Point } from '@bugdrop-js/core';

interface AreaSelectorProps {
  onSelect: (rect: { x: number; y: number; width: number; height: number }) => void;
  onCancel: () => void;
}

export function AreaSelector({ onSelect, onCancel }: AreaSelectorProps) {
  const [start, setStart] = useState<Point | null>(null);
  const [current, setCurrent] = useState<Point | null>(null);

  const selection = start && current ? normalizeRect(start, current) : null;

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (typeof window !== 'undefined') {
      window.getSelection()?.removeAllRanges();
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = { x: e.clientX, y: e.clientY };
    setStart(pt);
    setCurrent(pt);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!start) return;
    setCurrent({ x: e.clientX, y: e.clientY });
  };

  const handlePointerUp = () => {
    if (!start || !current) {
      setStart(null);
      setCurrent(null);
      return;
    }
    const rect = normalizeRect(start, current);
    setStart(null);
    setCurrent(null);
    if (rect.width >= 16 && rect.height >= 16) {
      onSelect(rect);
    }
  };

  return (
    <div
      className="bd-area-overlay"
      data-bugdrop-ignore="true"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDragStart={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
      role="application"
      aria-label="Select screenshot area"
      tabIndex={0}
    >
      <div className="bd-area-banner">
        Drag to select an area to capture · Press Esc to cancel
      </div>
      {selection && selection.width > 2 && selection.height > 2 && (
        <div
          className="bd-area-selection"
          style={{
            left: selection.x,
            top: selection.y,
            width: selection.width,
            height: selection.height,
          }}
        />
      )}
    </div>
  );
}
