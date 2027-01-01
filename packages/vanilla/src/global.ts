import { initBugDrop } from './widget';
import type { BugDropPosition, BugDropTheme } from '@bugdrop-js/core';
import type { BugDropInstance } from './types';

function readBool(value: string | null, fallback: boolean): boolean {
  if (value === null) return fallback;
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  return fallback;
}

function readPositiveInt(value: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : undefined;
}

function autoInitFromScript(): BugDropInstance | null {
  if (typeof document === 'undefined') return null;
  const script =
    (document.currentScript as HTMLScriptElement | null) ??
    document.querySelector<HTMLScriptElement>('script[data-endpoint][data-project-key]');
  if (!script) return null;

  const endpoint = script.getAttribute('data-endpoint')?.trim();
  const projectKey = script.getAttribute('data-project-key')?.trim();
  if (!endpoint || !projectKey) return null;

  const position = (script.getAttribute('data-position')?.trim() || undefined) as
    | BugDropPosition
    | undefined;
  const theme = (script.getAttribute('data-theme')?.trim() || undefined) as
    | BugDropTheme
    | undefined;

  const excludeRaw = script.getAttribute('data-exclude-paths')?.trim();
  const excludePaths = excludeRaw
    ? excludeRaw
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
    : undefined;

  return initBugDrop({
    endpoint,
    projectKey,
    position,
    theme,
    accentColor: script.getAttribute('data-accent-color')?.trim() || undefined,
    buttonLabel: script.getAttribute('data-button-label')?.trim() || undefined,
    dialogTitle: script.getAttribute('data-dialog-title')?.trim() || undefined,
    dialogSubtitle: script.getAttribute('data-dialog-subtitle')?.trim() || undefined,
    enabled: readBool(script.getAttribute('data-enabled'), true),
    excludePaths,
    captureNetworkErrors: readBool(script.getAttribute('data-capture-network-errors'), true),
    captureBreadcrumbs: readBool(script.getAttribute('data-capture-breadcrumbs'), true),
    showSeverity: readBool(script.getAttribute('data-show-severity'), false),
    showReference: readBool(script.getAttribute('data-show-reference'), false),
    showBranding: readBool(script.getAttribute('data-show-branding'), true),
    draggable: readBool(script.getAttribute('data-draggable'), true),
    collapsible: readBool(script.getAttribute('data-collapsible'), true),
    keyboardShortcut: readBool(script.getAttribute('data-keyboard-shortcut'), true),
    maxScreenshots: readPositiveInt(script.getAttribute('data-max-screenshots')),
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      autoInitFromScript();
    });
  } else {
    autoInitFromScript();
  }
}

export { initBugDrop };
