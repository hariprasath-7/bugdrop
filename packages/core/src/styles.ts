/**
 * Self-contained stylesheet injected inside the BugDrop Shadow DOM root.
 * Uses CSS custom properties so host apps can customize `--bd-accent` cleanly
 * without leaking styles in either direction.
 */
export const BUGDROP_SHADOW_CSS = `
:host {
  --bd-accent: #4f46e5;
  --bd-accent-hover: #4338ca;
  --bd-bg: #ffffff;
  --bd-surface: #f8fafc;
  --bd-border: #e2e8f0;
  --bd-text: #0f172a;
  --bd-muted: #64748b;
  --bd-danger: #dc2626;
  --bd-success: #16a34a;
  --bd-shadow: 0 20px 45px rgba(15, 23, 42, 0.22);
  --bd-radius: 14px;
  --bd-font: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;

  font-family: var(--bd-font);
  font-size: 14px;
  line-height: 1.45;
  color: var(--bd-text);
  box-sizing: border-box;
}

:host([data-theme="dark"]) {
  --bd-bg: #0f172a;
  --bd-surface: #1e293b;
  --bd-border: #334155;
  --bd-text: #f8fafc;
  --bd-muted: #94a3b8;
  --bd-shadow: 0 24px 54px rgba(0, 0, 0, 0.52);
}

*, *::before, *::after {
  box-sizing: border-box;
}

.bd-trigger-wrap {
  position: fixed;
  z-index: 2147483640;
  display: inline-flex;
  align-items: center;
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.97);
  color: #0f172a;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06), 0 8px 24px rgba(15, 23, 42, 0.12);
  transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
  will-change: transform;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

:host([data-theme="dark"]) .bd-trigger-wrap {
  background: rgba(15, 23, 42, 0.96);
  border-color: rgba(148, 163, 184, 0.22);
  color: #f8fafc;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3), 0 10px 28px rgba(0, 0, 0, 0.45);
}

.bd-trigger-wrap:hover {
  border-color: color-mix(in srgb, var(--bd-accent) 45%, var(--bd-border));
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08), 0 14px 32px rgba(15, 23, 42, 0.16);
}

:host([data-theme="dark"]) .bd-trigger-wrap:hover {
  border-color: color-mix(in srgb, var(--bd-accent) 55%, rgba(148, 163, 184, 0.3));
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35), 0 16px 36px rgba(0, 0, 0, 0.55);
}

.bd-trigger-wrap[data-position="left"] {
  left: 16px;
  top: 50%;
  transform: translateY(-50%);
}
.bd-trigger-wrap[data-position="left"]:hover {
  transform: translateY(-50%) scale(1.02);
}

.bd-trigger-wrap[data-position="right"] {
  right: 16px;
  top: 50%;
  transform: translateY(-50%);
}
.bd-trigger-wrap[data-position="right"]:hover {
  transform: translateY(-50%) scale(1.02);
}

.bd-trigger-wrap[data-position="bottom-left"] {
  left: 18px;
  bottom: 18px;
}
.bd-trigger-wrap[data-position="bottom-left"]:hover {
  transform: translateY(-2px);
}

.bd-trigger-wrap[data-position="bottom-right"] {
  right: 18px;
  bottom: 18px;
}
.bd-trigger-wrap[data-position="bottom-right"]:hover {
  transform: translateY(-2px);
}

.bd-trigger-wrap[data-dragging="true"] {
  cursor: grabbing;
  transition: none;
  box-shadow: 0 12px 34px rgba(15, 23, 42, 0.28);
}

.bd-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: none;
  border-radius: 999px;
  padding: 7px 10px 7px 8px;
  background: transparent;
  color: inherit;
  font-family: var(--bd-font);
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: -0.01em;
  line-height: 1;
  cursor: pointer;
}

.bd-trigger:focus-visible {
  outline: 2px solid var(--bd-accent);
  outline-offset: 2px;
}

.bd-trigger-icon {
  width: 22px;
  height: 22px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--bd-accent) 14%, transparent);
  color: var(--bd-accent);
  flex-shrink: 0;
  transition: background 0.16s ease, color 0.16s ease;
}

:host([data-theme="dark"]) .bd-trigger-icon {
  background: color-mix(in srgb, var(--bd-accent) 26%, transparent);
  color: color-mix(in srgb, var(--bd-accent) 55%, #ffffff);
}

.bd-trigger-wrap:hover .bd-trigger-icon {
  background: var(--bd-accent);
  color: #ffffff;
}

.bd-trigger-tuck {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  margin-right: 5px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--bd-muted);
  cursor: pointer;
  padding: 0;
  transition: background 0.12s ease, color 0.12s ease;
}

.bd-trigger-tuck:hover {
  background: color-mix(in srgb, var(--bd-muted) 18%, transparent);
  color: inherit;
}

.bd-edge-tab {
  position: fixed;
  z-index: 2147483640;
  bottom: 24px;
  width: 20px;
  height: 46px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: rgba(255, 255, 255, 0.96);
  color: var(--bd-accent);
  cursor: pointer;
  padding: 0;
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.14);
  opacity: 0.78;
  transition: opacity 0.15s ease, width 0.15s ease;
  will-change: transform, opacity;
}

:host([data-theme="dark"]) .bd-edge-tab {
  background: rgba(15, 23, 42, 0.94);
  border-color: rgba(148, 163, 184, 0.24);
  color: color-mix(in srgb, var(--bd-accent) 60%, #ffffff);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
}

.bd-edge-tab:hover {
  opacity: 1;
  width: 26px;
}

.bd-edge-tab[data-side="left"] {
  left: 0;
  border-left: none;
  border-radius: 0 10px 10px 0;
}

.bd-edge-tab[data-side="right"] {
  right: 0;
  border-right: none;
  border-radius: 10px 0 0 10px;
}

@media (max-width: 640px) {
  .bd-trigger-wrap[data-position="bottom-left"] {
    left: 12px;
    bottom: calc(env(safe-area-inset-bottom, 0px) + 76px);
  }
  .bd-trigger-wrap[data-position="bottom-right"] {
    right: 12px;
    bottom: calc(env(safe-area-inset-bottom, 0px) + 76px);
  }
  .bd-trigger-label {
    display: none;
  }
  .bd-trigger {
    padding: 7px;
  }
  .bd-trigger-tuck {
    width: 18px;
    height: 18px;
    margin-right: 4px;
    margin-left: -2px;
  }
  .bd-edge-tab {
    bottom: calc(env(safe-area-inset-bottom, 0px) + 84px);
    height: 42px;
  }
}

@keyframes bd-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes bd-dialog-in {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.bd-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483644;
  background: rgba(15, 23, 42, 0.62);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  animation: bd-fade-in 0.16s ease-out;
}

.bd-dialog {
  width: 100%;
  max-width: 520px;
  max-height: 92vh;
  display: flex;
  flex-direction: column;
  background: var(--bd-bg);
  color: var(--bd-text);
  border: 1px solid var(--bd-border);
  border-radius: 16px;
  box-shadow: var(--bd-shadow);
  overflow: hidden;
  animation: bd-dialog-in 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.bd-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.bd-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid var(--bd-border);
  border-radius: 999px;
  padding: 6px 12px;
  background: var(--bd-surface);
  color: var(--bd-muted);
  font-family: var(--bd-font);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease, color 0.14s ease;
}

.bd-chip:hover {
  border-color: color-mix(in srgb, var(--bd-accent) 45%, var(--bd-border));
  color: var(--bd-text);
}

.bd-chip--active {
  background: color-mix(in srgb, var(--bd-accent) 14%, var(--bd-bg));
  border-color: var(--bd-accent);
  color: var(--bd-accent);
  font-weight: 600;
}

:host([data-theme="dark"]) .bd-chip--active {
  background: color-mix(in srgb, var(--bd-accent) 24%, var(--bd-bg));
  color: color-mix(in srgb, var(--bd-accent) 52%, #ffffff);
}

.bd-dropzone {
  border: 1.5px dashed var(--bd-border);
  border-radius: 10px;
  padding: 10px;
  background: var(--bd-surface);
  transition: border-color 0.14s ease, background 0.14s ease;
}

.bd-dropzone--active {
  border-color: var(--bd-accent);
  background: color-mix(in srgb, var(--bd-accent) 8%, var(--bd-bg));
}

.bd-dropzone-hint {
  margin: 8px 0 0;
  font-size: 11px;
  color: var(--bd-muted);
}

.bd-draft-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 20px;
  border-top: 1px solid color-mix(in srgb, var(--bd-danger) 30%, var(--bd-border));
  background: color-mix(in srgb, var(--bd-danger) 7%, var(--bd-bg));
  font-size: 12.5px;
  flex-shrink: 0;
}

.bd-draft-bar strong {
  color: var(--bd-text);
}

.bd-capture-bar {
  position: fixed;
  z-index: 2147483643;
  left: 50%;
  bottom: 18px;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: rgba(255, 255, 255, 0.97);
  color: var(--bd-text);
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08), 0 12px 30px rgba(15, 23, 42, 0.18);
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
  max-width: calc(100vw - 16px);
  flex-wrap: nowrap;
  transition: box-shadow 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
}

:host([data-theme="dark"]) .bd-capture-bar {
  background: rgba(15, 23, 42, 0.96);
  border-color: rgba(148, 163, 184, 0.28);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35), 0 16px 36px rgba(0, 0, 0, 0.55);
}

.bd-capture-bar[data-dragging="true"] {
  cursor: grabbing;
  transition: none;
  box-shadow: 0 14px 36px rgba(15, 23, 42, 0.28);
}

@keyframes bd-capture-flash {
  0% {
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--bd-success) 65%, transparent), 0 12px 30px rgba(15, 23, 42, 0.18);
    border-color: var(--bd-success);
  }
  100% {
    box-shadow: 0 0 0 8px transparent, 0 12px 30px rgba(15, 23, 42, 0.18);
    border-color: rgba(15, 23, 42, 0.14);
  }
}

.bd-capture-bar--flash {
  animation: bd-capture-flash 0.55s ease-out;
}

.bd-capture-handle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 24px;
  color: var(--bd-muted);
  flex-shrink: 0;
}

.bd-capture-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--bd-accent) 14%, transparent);
  color: var(--bd-accent);
  font-size: 11.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

:host([data-theme="dark"]) .bd-capture-count {
  background: color-mix(in srgb, var(--bd-accent) 26%, transparent);
  color: color-mix(in srgb, var(--bd-accent) 55%, #ffffff);
}

.bd-capture-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--bd-border);
  background: var(--bd-surface);
  color: var(--bd-text);
  font-family: var(--bd-font);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 0.12s ease, background 0.12s ease, opacity 0.12s ease;
}

.bd-capture-btn:hover:not(:disabled) {
  border-color: var(--bd-accent);
}

.bd-capture-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.bd-capture-btn--primary {
  background: var(--bd-accent);
  border-color: var(--bd-accent);
  color: #ffffff;
}

.bd-capture-btn--primary:hover:not(:disabled) {
  background: var(--bd-accent-hover);
  border-color: var(--bd-accent-hover);
}

.bd-capture-btn--icon {
  width: 28px;
  padding: 0;
  color: var(--bd-muted);
}

.bd-capture-btn--icon:hover:not(:disabled) {
  color: var(--bd-danger);
  border-color: color-mix(in srgb, var(--bd-danger) 45%, var(--bd-border));
}

.bd-capture-toast {
  position: fixed;
  z-index: 2147483644;
  left: 50%;
  transform: translateX(-50%);
  bottom: 72px;
  padding: 7px 14px;
  border-radius: 999px;
  background: #0f172a;
  color: #f8fafc;
  font-size: 12px;
  font-weight: 600;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.28);
  pointer-events: none;
  animation: bd-fade-in 0.16s ease-out;
  white-space: nowrap;
  max-width: calc(100vw - 24px);
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (max-width: 640px) {
  .bd-capture-bar {
    gap: 4px;
    padding: 5px 6px;
    overflow-x: auto;
  }
  .bd-capture-btn {
    padding: 0 8px;
    font-size: 11.5px;
  }
  .bd-capture-handle {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bd-backdrop,
  .bd-dialog,
  .bd-success-icon {
    animation: none;
  }
}

.bd-dialog--wide {
  max-width: 980px;
}

.bd-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid var(--bd-border);
  flex-shrink: 0;
}

.bd-form {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.bd-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
}

.bd-badge {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--bd-accent);
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.bd-heading {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}

.bd-subheading {
  margin: 0;
  font-size: 12px;
  color: var(--bd-muted);
}

.bd-icon-btn {
  border: 1px solid transparent;
  background: transparent;
  color: var(--bd-muted);
  border-radius: 8px;
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.bd-icon-btn:hover {
  background: var(--bd-surface);
  color: var(--bd-text);
}

.bd-body {
  padding: 18px 20px;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.bd-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.bd-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

@media (max-width: 520px) {
  .bd-row {
    grid-template-columns: 1fr;
  }
}

.bd-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--bd-text);
}

.bd-optional {
  color: var(--bd-muted);
  font-weight: 400;
}

.bd-input,
.bd-select,
.bd-textarea {
  width: 100%;
  border: 1px solid var(--bd-border);
  background: var(--bd-bg);
  color: var(--bd-text);
  border-radius: 8px;
  padding: 8px 11px;
  font-family: var(--bd-font);
  font-size: 13.5px;
  outline: none;
  transition: border-color 0.12s ease, box-shadow 0.12s ease;
}

.bd-input:focus,
.bd-select:focus,
.bd-textarea:focus {
  border-color: var(--bd-accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--bd-accent) 22%, transparent);
}

.bd-textarea {
  resize: vertical;
  min-height: 86px;
}

.bd-shot-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.bd-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 8px;
  padding: 8px 13px;
  font-family: var(--bd-font);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid var(--bd-border);
  background: var(--bd-surface);
  color: var(--bd-text);
  transition: background 0.12s ease, border-color 0.12s ease, opacity 0.12s ease;
}

.bd-btn:hover:not(:disabled) {
  border-color: var(--bd-accent);
}

.bd-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.bd-btn--primary {
  background: var(--bd-accent);
  border-color: var(--bd-accent);
  color: #ffffff;
}

.bd-btn--primary:hover:not(:disabled) {
  background: var(--bd-accent-hover);
  border-color: var(--bd-accent-hover);
}

.bd-btn--sm {
  padding: 6px 10px;
  font-size: 12px;
}

.bd-btn--active {
  background: color-mix(in srgb, var(--bd-accent) 16%, var(--bd-bg));
  border-color: var(--bd-accent);
  color: var(--bd-accent);
}

.bd-shot-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 4px;
}

@media (max-width: 460px) {
  .bd-shot-grid {
    grid-template-columns: 1fr;
  }
}

.bd-shot-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  border: 1px solid var(--bd-border);
  border-radius: 9px;
  padding: 6px;
  background: var(--bd-bg);
}

.bd-shot-card {
  position: relative;
  border: 1px solid var(--bd-border);
  border-radius: 6px;
  overflow: hidden;
  background: var(--bd-surface);
  aspect-ratio: 16 / 10;
}

.bd-shot-card img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.bd-shot-top {
  position: absolute;
  inset: 0 0 auto 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 4px;
  pointer-events: none;
}

.bd-shot-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.8);
  color: #f8fafc;
  font-size: 10.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.bd-shot-reorder {
  display: inline-flex;
  gap: 3px;
  pointer-events: auto;
}

.bd-shot-overlay {
  position: absolute;
  inset: auto 0 0 0;
  display: flex;
  justify-content: space-between;
  padding: 4px;
  background: linear-gradient(transparent, rgba(15, 23, 42, 0.78));
}

.bd-shot-mini-btn {
  border: none;
  border-radius: 6px;
  padding: 3px 7px;
  font-size: 11px;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.92);
  color: #0f172a;
  cursor: pointer;
}

.bd-shot-mini-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.bd-shot-mini-btn--danger {
  background: rgba(220, 38, 38, 0.92);
  color: #fff;
}

.bd-shot-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.bd-shot-path {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10.5px;
  color: var(--bd-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bd-shot-caption {
  width: 100%;
  border: 1px solid var(--bd-border);
  background: var(--bd-surface);
  color: var(--bd-text);
  border-radius: 6px;
  padding: 4px 7px;
  font-family: var(--bd-font);
  font-size: 11.5px;
  outline: none;
}

.bd-shot-caption:focus {
  border-color: var(--bd-accent);
  background: var(--bd-bg);
}

.bd-details {
  border: 1px solid var(--bd-border);
  border-radius: 8px;
  background: var(--bd-surface);
  padding: 10px 12px;
  font-size: 12px;
  color: var(--bd-muted);
}

.bd-details-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border: none;
  background: transparent;
  padding: 0;
  color: var(--bd-text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.bd-details-pre {
  margin: 8px 0 0;
  padding: 8px;
  border-radius: 6px;
  background: var(--bd-bg);
  border: 1px solid var(--bd-border);
  max-height: 130px;
  overflow: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  white-space: pre-wrap;
  word-break: break-word;
}

.bd-alert {
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 12.5px;
  border: 1px solid transparent;
}

.bd-alert--error {
  background: color-mix(in srgb, var(--bd-danger) 10%, var(--bd-bg));
  border-color: color-mix(in srgb, var(--bd-danger) 35%, transparent);
  color: var(--bd-danger);
}

.bd-alert--info {
  background: color-mix(in srgb, var(--bd-accent) 9%, var(--bd-bg));
  border-color: color-mix(in srgb, var(--bd-accent) 30%, transparent);
  color: var(--bd-text);
}

.bd-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 20px;
  border-top: 1px solid var(--bd-border);
  background: var(--bd-surface);
  flex-shrink: 0;
}

.bd-hint {
  font-size: 11.5px;
  color: var(--bd-muted);
}

@keyframes bd-pop-in {
  0% {
    transform: scale(0.72);
    opacity: 0;
  }
  65% {
    transform: scale(1.06);
    opacity: 1;
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}

@keyframes bd-spin {
  to {
    transform: rotate(360deg);
  }
}

.bd-spinner {
  width: 13px;
  height: 13px;
  border: 2px solid rgba(255, 255, 255, 0.35);
  border-top-color: #ffffff;
  border-radius: 999px;
  animation: bd-spin 0.7s linear infinite;
}

.bd-success {
  text-align: center;
  padding: 34px 22px 26px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.bd-success-icon {
  width: 56px;
  height: 56px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--bd-success) 14%, transparent);
  border: 1px solid color-mix(in srgb, var(--bd-success) 32%, transparent);
  color: var(--bd-success);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  animation: bd-pop-in 0.36s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.bd-success-title {
  margin: 6px 0 0;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--bd-text);
}

.bd-success-desc {
  margin: 0;
  max-width: 340px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--bd-muted);
}

.bd-ref-pill {
  margin-top: 6px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--bd-border);
  background: var(--bd-surface);
  color: var(--bd-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease;
}

.bd-ref-pill:hover {
  border-color: var(--bd-accent);
}

.bd-ref-pill-tag {
  font-family: var(--bd-font);
  font-size: 11px;
  font-weight: 500;
  color: var(--bd-muted);
}

.bd-editor-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--bd-border);
  background: var(--bd-surface);
}

.bd-editor-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.bd-swatch {
  width: 20px;
  height: 20px;
  border-radius: 999px;
  border: 1.5px solid color-mix(in srgb, var(--bd-text) 20%, transparent);
  cursor: pointer;
  padding: 0;
  transition: transform 0.12s ease, border-color 0.12s ease;
}

.bd-swatch--active {
  border-width: 2px;
  border-color: var(--bd-text);
  transform: scale(1.12);
}

.bd-canvas-stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #0b1120;
  padding: 14px;
  overflow: auto;
  max-height: 62vh;
}

.bd-canvas {
  max-width: 100%;
  max-height: 58vh;
  cursor: crosshair;
  border-radius: 6px;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.45);
  touch-action: none;
}

.bd-crop-box {
  position: absolute;
  border: 2px dashed #38bdf8;
  background: rgba(56, 189, 248, 0.16);
  pointer-events: none;
}

.bd-honeypot {
  position: absolute;
  left: -9999px;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

.bd-area-overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483645;
  cursor: crosshair;
  background: rgba(15, 23, 42, 0.35);
  user-select: none;
  -webkit-user-select: none;
}

.bd-area-banner {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  background: #0f172a;
  color: #f8fafc;
  padding: 8px 16px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
  pointer-events: none;
}

.bd-area-selection {
  position: fixed;
  border: 2px solid #38bdf8;
  background: rgba(56, 189, 248, 0.14);
  pointer-events: none;
}
`;
