import {
  attachScreenshotContext,
  BreadcrumbBuffer,
  BUGDROP_CONSTANTS,
  BUGDROP_SHADOW_CSS,
  BugDropApiError,
  BugDropClient,
  captureDomScreenshot,
  captureScreenScreenshot,
  clearDraft,
  collectEnvironmentInfo,
  ConsoleErrorBuffer,
  createDraftId,
  cropScreenshot,
  dehydrateScreenshots,
  fileToScreenshot,
  formatBugDropValidationError,
  formatScreenCaptureError,
  hydrateDraftScreenshots,
  loadDraft,
  matchesExcludePath,
  NetworkErrorBuffer,
  purgeStaleDrafts,
  resolveMaxScreenshots,
  saveDraft,
  type BreadcrumbEntry,
  type BugCategory,
  type BugDropSubmitResult,
  type BugDropTheme,
  type ConsoleErrorEntry,
  type EnvironmentInfo,
  type NetworkErrorEntry,
  type ScreenshotItem,
} from '@bugdrop-js/core';
import { createAnnotationEditor } from './annotationEditor';
import { createAreaSelector } from './areaSelector';
import {
  BUG_ICON_SVG,
  CHECK_ICON_SVG,
  CHEVRON_LEFT_SVG,
  CHEVRON_RIGHT_SVG,
  el,
  svgFromMarkup,
} from './dom';
import type { BugDropInstance, BugDropVanillaOptions } from './types';

const CATEGORIES: Array<{ value: BugCategory; label: string }> = [
  { value: 'bug', label: 'Bug' },
  { value: 'ui', label: 'Visual' },
  { value: 'performance', label: 'Slow' },
  { value: 'feature', label: 'Idea' },
  { value: 'other', label: 'Other' },
];

const SEVERITIES: Array<{ value: 'low' | 'medium' | 'high' | 'critical'; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

function resolveTheme(theme: BugDropTheme): 'light' | 'dark' {
  if (theme === 'light' || theme === 'dark') return theme;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function formatFriendlyError(err: unknown): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'You appear to be offline. Please check your internet connection and try again.';
  }
  if (err instanceof BugDropApiError) {
    if (err.status === 413) {
      return 'Your screenshots are too large to send together. Try removing one or cropping smaller.';
    }
    if (err.status === 429) {
      return 'Too many reports sent in a short time. Please wait a minute and try again.';
    }
    if (err.status === 403) {
      return 'This site is not allowed to send reports right now. Please contact support.';
    }
    if (err.status >= 500) {
      return 'We could not send your report right now. Please try again in a moment.';
    }
    if (err.status === 400) {
      return formatBugDropValidationError(err);
    }
    return err.message;
  }
  if (err instanceof TypeError) {
    return 'Could not reach the feedback service. Please check your connection and try again.';
  }
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

function logSetupHint(err: unknown): void {
  if (err instanceof BugDropApiError && err.status === 400 && err.details) {
    console.warn('[BugDrop] Validation failed:', err.message, err.details);
    return;
  }
  if (
    err instanceof BugDropApiError &&
    (err.status === 403 || err.status === 404) &&
    (err.hint || err.setupUrl)
  ) {
    console.warn(
      `[BugDrop] ${err.message}${err.hint ? ` — ${err.hint}` : ''}${err.setupUrl ? ` Authorize here: ${err.setupUrl}` : ''}`,
    );
  }
}

export function initBugDrop(options: BugDropVanillaOptions): BugDropInstance {
  const client = new BugDropClient({
    endpoint: options.endpoint,
    projectKey: options.projectKey,
  });

  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return {
      open: () => {},
      close: () => {},
      reportError: (err, opts) => client.reportError(err, opts),
      destroy: () => {},
    };
  }

  const enabled = options.enabled ?? true;
  const excludePaths = options.excludePaths;
  if (!enabled) {
    return {
      open: () => {},
      close: () => {},
      reportError: (err, opts) => client.reportError(err, opts),
      destroy: () => {},
    };
  }

  const position = options.position ?? 'bottom-left';
  const theme = options.theme ?? 'auto';
  const buttonLabel = options.buttonLabel ?? 'Report issue';
  const dialogTitle = options.dialogTitle ?? 'Report an issue';
  const dialogSubtitle = options.dialogSubtitle ?? 'Help us improve by sharing what happened.';
  const successTitle = options.successTitle ?? 'Thanks for letting us know!';
  const successMessage =
    options.successMessage ?? 'We received your report and will take a look shortly.';
  const showReference = options.showReference ?? false;
  const showSeverity = options.showSeverity ?? false;
  const showBranding = options.showBranding ?? true;
  const keyboardShortcut = options.keyboardShortcut ?? true;
  const captureConsoleErrors = options.captureConsoleErrors ?? true;
  const captureNetworkErrors = options.captureNetworkErrors ?? true;
  const captureBreadcrumbs = options.captureBreadcrumbs ?? true;
  const draggable = options.draggable ?? true;
  const collapsible = options.collapsible ?? true;
  const hideTrigger = options.hideTrigger ?? false;
  const maxShots = resolveMaxScreenshots(options.maxScreenshots);

  const posStorageKey = `bugdrop:trigger-pos:${options.projectKey}`;
  const collapseStorageKey = `bugdrop:trigger-collapsed:${options.projectKey}`;

  let isOpen = options.defaultOpen ?? false;
  let minimized = false;
  let selectingArea = false;
  let editingShotId: string | null = null;
  let confirmDiscard = false;
  let collapsed = false;
  let dragPos: { x: number; y: number } | null = null;
  let captureBarPos: { x: number; y: number } | null = null;
  let captureBarFlash = false;
  let captureToast: string | null = null;
  let captureSource: 'modal' | 'bar' = 'modal';
  let suppressClick = false;
  let cleanupDragListeners: (() => void) | null = null;
  let cleanupBarDragListeners: (() => void) | null = null;
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let flashTimer: ReturnType<typeof setTimeout> | null = null;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let draftId = createDraftId();
  let draftLoaded = false;
  let destroyed = false;

  let baseConsoleErrors: ConsoleErrorEntry[] = [];
  let baseNetworkErrors: NetworkErrorEntry[] = [];
  let baseBreadcrumbs: BreadcrumbEntry[] = [];

  let title = '';
  let description = '';
  let category: BugCategory = 'bug';
  let severity: 'low' | 'medium' | 'high' | 'critical' = 'medium';
  let reporterName = options.defaultReporter?.name ?? '';
  let reporterEmail = options.defaultReporter?.email ?? '';
  let honeypot = '';
  let screenshots: ScreenshotItem[] = [];
  let envInfo: EnvironmentInfo = collectEnvironmentInfo();
  let consoleErrors: ConsoleErrorEntry[] = [];
  let networkErrors: NetworkErrorEntry[] = [];
  let breadcrumbs: BreadcrumbEntry[] = [];
  let showDetails = false;
  let capturing = false;
  let submitting = false;
  let errorMsg: string | null = null;
  let submitResult: BugDropSubmitResult | null = null;
  let copiedRef = false;

  try {
    if (window.localStorage.getItem(collapseStorageKey) === '1') collapsed = true;
    const savedPos = window.localStorage.getItem(posStorageKey);
    if (savedPos && draggable) {
      const parsed = JSON.parse(savedPos) as { x?: number; y?: number };
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        dragPos = {
          x: Math.max(8, Math.min(window.innerWidth - 56, parsed.x)),
          y: Math.max(8, Math.min(window.innerHeight - 56, parsed.y)),
        };
      }
    }
  } catch {
    // Ignore storage errors.
  }

  let uninstallConsoleBuffer: (() => void) | null = null;
  let uninstallNetworkBuffer: (() => void) | null = null;
  let uninstallBreadcrumbBuffer: (() => void) | null = null;
  const consoleBuffer = new ConsoleErrorBuffer(BUGDROP_CONSTANTS.MAX_CONSOLE_ERRORS);
  const networkBuffer = new NetworkErrorBuffer({
    maxEntries: BUGDROP_CONSTANTS.MAX_NETWORK_ERRORS,
    ignoreUrlPrefix: options.endpoint,
  });
  const breadcrumbBuffer = new BreadcrumbBuffer(BUGDROP_CONSTANTS.MAX_BREADCRUMBS);
  if (captureConsoleErrors) {
    uninstallConsoleBuffer = consoleBuffer.install();
  }
  if (captureNetworkErrors) {
    uninstallNetworkBuffer = networkBuffer.install();
  }
  if (captureBreadcrumbs) {
    uninstallBreadcrumbBuffer = breadcrumbBuffer.install();
  }

  const isRouteExcluded = () => matchesExcludePath(window.location.pathname, excludePaths);

  const host = document.createElement('div');
  host.setAttribute('data-bugdrop-ignore', 'true');
  host.setAttribute('data-bugdrop-root', 'true');
  host.setAttribute('data-theme', resolveTheme(theme));
  if (options.accentColor) {
    host.style.setProperty('--bd-accent', options.accentColor);
    host.style.setProperty('--bd-accent-hover', options.accentColor);
  }
  const shadow = host.attachShadow({ mode: 'open' });
  const styleEl = document.createElement('style');
  styleEl.textContent = BUGDROP_SHADOW_CSS;
  const mount = document.createElement('div');
  shadow.append(styleEl, mount);
  document.body.appendChild(host);

  let themeMq: MediaQueryList | null = null;
  const onThemeChange = (e: MediaQueryListEvent) => {
    host.setAttribute('data-theme', e.matches ? 'dark' : 'light');
  };
  if (theme === 'auto' && typeof window.matchMedia === 'function') {
    themeMq = window.matchMedia('(prefers-color-scheme: dark)');
    themeMq.addEventListener('change', onThemeChange);
  }

  const getDockedSide = (): 'left' | 'right' => {
    if (dragPos) return dragPos.x < window.innerWidth / 2 ? 'left' : 'right';
    return position === 'right' || position === 'bottom-right' ? 'right' : 'left';
  };

  const hasDraft = () =>
    !submitResult && (title.trim().length > 0 || description.trim().length > 0 || screenshots.length > 0);

  const mergeUniqueByKey = <T extends { timestamp: string }>(
    base: T[],
    live: T[],
    getKey: (item: T) => string,
    maxLen: number,
  ): T[] => {
    const seen = new Set<string>();
    const merged: T[] = [];
    for (const item of [...base, ...live]) {
      const key = getKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
    return merged.length > maxLen ? merged.slice(merged.length - maxLen) : merged;
  };

  const getMergedDiagnostics = () => {
    const liveConsole = captureConsoleErrors ? consoleBuffer.getEntries() : [];
    const liveNetwork = captureNetworkErrors ? networkBuffer.getEntries() : [];
    const liveBreadcrumbs = captureBreadcrumbs ? breadcrumbBuffer.getEntries() : [];
    return {
      nextConsole: mergeUniqueByKey(
        baseConsoleErrors,
        liveConsole,
        (e) => `${e.timestamp}|${e.level}|${e.message}`,
        BUGDROP_CONSTANTS.MAX_CONSOLE_ERRORS,
      ),
      nextNetwork: mergeUniqueByKey(
        baseNetworkErrors,
        liveNetwork,
        (e) => `${e.timestamp}|${e.method}|${e.url}|${e.status}`,
        BUGDROP_CONSTANTS.MAX_NETWORK_ERRORS,
      ),
      nextBreadcrumbs: mergeUniqueByKey(
        baseBreadcrumbs,
        liveBreadcrumbs,
        (e) => `${e.timestamp}|${e.type}|${e.message}`,
        BUGDROP_CONSTANTS.MAX_BREADCRUMBS,
      ),
    };
  };

  const persistDraftNow = async (overrideMinimized?: boolean) => {
    if (destroyed || submitResult) return;
    const nextMinimized = overrideMinimized ?? minimized;
    if (!nextMinimized && !hasDraft()) {
      await clearDraft(options.projectKey);
      return;
    }
    const diag = getMergedDiagnostics();
    await saveDraft({
      id: draftId,
      projectKey: options.projectKey,
      title,
      description,
      category,
      severity,
      reporterName,
      reporterEmail,
      minimized: nextMinimized,
      envInfo,
      consoleErrors: diag.nextConsole,
      networkErrors: diag.nextNetwork,
      breadcrumbs: diag.nextBreadcrumbs,
      screenshots: dehydrateScreenshots(screenshots),
      updatedAt: Date.now(),
    });
  };

  const scheduleSaveDraft = () => {
    if (!draftLoaded || destroyed || submitResult) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      void persistDraftNow();
    }, 150);
  };

  const showBarFeedback = (message: string, flash = true) => {
    captureToast = message;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      captureToast = null;
      if (!destroyed && minimized && !isOpen) render();
    }, 2200);
    if (flash) {
      captureBarFlash = true;
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(() => {
        captureBarFlash = false;
        if (!destroyed && minimized && !isOpen) render();
      }, 600);
    }
  };

  const resetForm = () => {
    if (saveTimer) clearTimeout(saveTimer);
    draftId = createDraftId();
    baseConsoleErrors = [];
    baseNetworkErrors = [];
    baseBreadcrumbs = [];
    void clearDraft(options.projectKey);
    title = '';
    description = '';
    category = 'bug';
    severity = 'medium';
    reporterName = options.defaultReporter?.name ?? '';
    reporterEmail = options.defaultReporter?.email ?? '';
    honeypot = '';
    screenshots = [];
    showDetails = false;
    confirmDiscard = false;
    minimized = false;
    errorMsg = null;
    submitResult = null;
    copiedRef = false;
  };

  const openWidget = () => {
    if (isRouteExcluded()) return;
    const diag = getMergedDiagnostics();
    if (!hasDraft() && !minimized) {
      envInfo = collectEnvironmentInfo();
    }
    consoleErrors = diag.nextConsole;
    networkErrors = diag.nextNetwork;
    breadcrumbs = diag.nextBreadcrumbs;
    errorMsg = null;
    submitResult = null;
    confirmDiscard = false;
    copiedRef = false;
    minimized = false;
    isOpen = true;
    render();
    setTimeout(() => {
      (mount.querySelector('#bd-title') as HTMLInputElement | null)?.focus();
    }, 30);
  };

  const minimizeForCapture = () => {
    const diag = getMergedDiagnostics();
    consoleErrors = diag.nextConsole;
    networkErrors = diag.nextNetwork;
    breadcrumbs = diag.nextBreadcrumbs;
    confirmDiscard = false;
    editingShotId = null;
    selectingArea = false;
    isOpen = false;
    minimized = true;
    void persistDraftNow(true);
    showBarFeedback('Navigate to another page, then click Capture.', false);
    render();
  };

  const closeImmediately = () => {
    isOpen = false;
    minimized = false;
    selectingArea = false;
    editingShotId = null;
    confirmDiscard = false;
    render();
  };

  const discardDraft = () => {
    resetForm();
    closeImmediately();
  };

  const requestClose = () => {
    if (hasDraft()) {
      confirmDiscard = true;
      render();
      return;
    }
    closeImmediately();
  };

  const addScreenshotWithContext = (
    rawShot: ScreenshotItem,
    openInEditor = false,
    fromBar = false,
  ) => {
    if (screenshots.length >= maxShots) {
      const msg = fromBar
        ? `Maximum of ${maxShots} screenshots reached.`
        : `You can attach up to ${maxShots} screenshots.`;
      if (fromBar) showBarFeedback(msg, false);
      else errorMsg = msg;
      return;
    }
    const diag = getMergedDiagnostics();
    const contextual = attachScreenshotContext(rawShot, {
      stepIndex: diag.nextBreadcrumbs.length,
    });
    consoleErrors = diag.nextConsole;
    networkErrors = diag.nextNetwork;
    breadcrumbs = diag.nextBreadcrumbs;
    screenshots = [...screenshots, contextual];
    void persistDraftNow(fromBar ? true : minimized);
    if (fromBar) {
      showBarFeedback(`Screenshot ${screenshots.length}/${maxShots} saved.`);
    } else if (openInEditor) {
      editingShotId = contextual.id;
    }
  };

  const moveScreenshot = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= screenshots.length) return;
    const next = [...screenshots];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(target, 0, item);
    screenshots = next;
    scheduleSaveDraft();
    render();
  };

  const setCollapsedPersisted = (next: boolean) => {
    if (next && dragPos) {
      try {
        window.localStorage.setItem(posStorageKey, JSON.stringify(dragPos));
      } catch {
        // Ignore storage errors.
      }
    }
    collapsed = next;
    try {
      window.localStorage.setItem(collapseStorageKey, next ? '1' : '0');
    } catch {
      // Ignore storage errors.
    }
    render();
  };

  const handleFiles = async (files: FileList | File[]) => {
    errorMsg = null;
    for (const file of Array.from(files)) {
      if (screenshots.length >= maxShots) {
        errorMsg = `Maximum of ${maxShots} screenshots reached.`;
        break;
      }
      try {
        const shot = await fileToScreenshot(file);
        addScreenshotWithContext(shot, false, false);
      } catch (err) {
        errorMsg = err instanceof Error ? err.message : 'Could not load that image file.';
      }
    }
    render();
  };

  const renderCaptureBar = () => {
    if (!minimized || isOpen || selectingArea || capturing) return;

    if (captureToast) {
      mount.appendChild(
        el('div', {
          className: 'bd-capture-toast',
          role: 'status',
          'aria-live': 'polite',
          textContent: captureToast,
        }),
      );
    }

    const handle = el('span', { className: 'bd-capture-handle', 'aria-hidden': 'true', title: 'Drag to move' }, [
      svgFromMarkup(
        '<svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor"><circle cx="2.5" cy="2.5" r="1.2"/><circle cx="7.5" cy="2.5" r="1.2"/><circle cx="2.5" cy="7" r="1.2"/><circle cx="7.5" cy="7" r="1.2"/><circle cx="2.5" cy="11.5" r="1.2"/><circle cx="7.5" cy="11.5" r="1.2"/></svg>',
      ),
    ]);

    const countBadge = el('span', {
      className: 'bd-capture-count',
      title: 'Attached screenshots',
      textContent: `${screenshots.length}/${maxShots}`,
    });

    const maxReached = screenshots.length >= maxShots;
    const capBtn = el('button', {
      type: 'button',
      className: 'bd-capture-btn',
      disabled: capturing || maxReached,
      textContent: 'Capture Page',
    });
    capBtn.addEventListener('click', async () => {
      if (screenshots.length >= maxShots) {
        showBarFeedback(`Maximum of ${maxShots} screenshots reached.`, false);
        render();
        return;
      }
      captureSource = 'bar';
      minimized = false;
      capturing = true;
      render();
      try {
        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        const shot = await captureDomScreenshot();
        addScreenshotWithContext(shot, false, true);
      } catch {
        showBarFeedback('Could not capture this page automatically. Try "Screen" or upload an image.', false);
      } finally {
        capturing = false;
        minimized = true;
        render();
      }
    });

    const areaBtn = el('button', {
      type: 'button',
      className: 'bd-capture-btn',
      disabled: capturing || maxReached,
      textContent: 'Select Area',
    });
    areaBtn.addEventListener('click', () => {
      if (screenshots.length >= maxShots) {
        showBarFeedback(`Maximum of ${maxShots} screenshots reached.`, false);
        render();
        return;
      }
      captureSource = 'bar';
      minimized = false;
      selectingArea = true;
      render();
    });

    const resumeBtn = el('button', {
      type: 'button',
      className: 'bd-capture-btn bd-capture-btn--primary',
      textContent: 'Back to report',
    });
    resumeBtn.addEventListener('click', openWidget);

    const discardBtn = el('button', {
      type: 'button',
      className: 'bd-capture-btn bd-capture-btn--icon',
      'aria-label': 'Discard draft',
      title: 'Discard draft',
      textContent: '✕',
    });
    discardBtn.addEventListener('click', discardDraft);

    const bar = el(
      'div',
      {
        className: `bd-capture-bar${captureBarFlash ? ' bd-capture-bar--flash' : ''}`,
        role: 'region',
        'aria-label': 'Multi-page capture toolbar',
      },
      [handle, countBadge, capBtn, areaBtn, resumeBtn, discardBtn],
    );

    if (captureBarPos) {
      bar.style.left = `${captureBarPos.x}px`;
      bar.style.top = `${captureBarPos.y}px`;
      bar.style.bottom = 'auto';
      bar.style.transform = 'none';
    }

    bar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).closest('button')) return;
      const rect = bar.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      const originX = rect.left;
      const originY = rect.top;
      const pointerId = e.pointerId;
      let moved = false;

      const onMove = (me: PointerEvent) => {
        if (me.pointerId !== pointerId) return;
        const dx = me.clientX - startX;
        const dy = me.clientY - startY;
        if (!moved && Math.hypot(dx, dy) < 4) return;
        moved = true;
        bar.setAttribute('data-dragging', 'true');
        const nextX = Math.max(8, Math.min(window.innerWidth - (bar.offsetWidth || 320) - 8, originX + dx));
        const nextY = Math.max(8, Math.min(window.innerHeight - (bar.offsetHeight || 42) - 8, originY + dy));
        captureBarPos = { x: nextX, y: nextY };
        bar.style.left = `${nextX}px`;
        bar.style.top = `${nextY}px`;
        bar.style.bottom = 'auto';
        bar.style.transform = 'none';
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        cleanupBarDragListeners = null;
      };

      const onUp = (ue: PointerEvent) => {
        if (ue.pointerId !== pointerId) return;
        cleanup();
        bar.removeAttribute('data-dragging');
      };

      cleanupBarDragListeners?.();
      cleanupBarDragListeners = cleanup;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });

    mount.appendChild(bar);
  };

  const renderTrigger = () => {
    if (hideTrigger || isOpen || minimized || selectingArea || capturing) return;

    const dockedSide = getDockedSide();
    if (collapsed) {
      const tab = el('button', {
        type: 'button',
        className: 'bd-edge-tab',
        'data-side': dockedSide,
        'aria-label': 'Show report issue button',
        title: `Show ${buttonLabel}`,
      }, [svgFromMarkup(dockedSide === 'right' ? CHEVRON_LEFT_SVG(12) : CHEVRON_RIGHT_SVG(12))]);
      if (dragPos) {
        tab.style.top = `${dragPos.y}px`;
        tab.style.bottom = 'auto';
      }
      tab.addEventListener('click', () => setCollapsedPersisted(false));
      mount.appendChild(tab);
      return;
    }

    const wrap = el('div', {
      className: 'bd-trigger-wrap',
      'data-position': dragPos ? 'custom' : position,
    });
    if (dragPos) {
      wrap.style.left = `${dragPos.x}px`;
      wrap.style.top = `${dragPos.y}px`;
      wrap.style.right = 'auto';
      wrap.style.bottom = 'auto';
      wrap.style.transform = 'none';
    }

    const triggerBtn = el('button', {
      type: 'button',
      className: 'bd-trigger',
      'data-position': position,
      'aria-label': buttonLabel,
      title: `${buttonLabel}${keyboardShortcut ? ' (Alt+Shift+B)' : ''}${draggable ? ' · Drag to move' : ''}`,
    }, [
      el('span', { className: 'bd-trigger-icon', 'aria-hidden': 'true' }, [svgFromMarkup(BUG_ICON_SVG(13))]),
      el('span', { className: 'bd-trigger-label', textContent: buttonLabel }),
    ]);

    triggerBtn.addEventListener('click', () => {
      if (suppressClick) return;
      openWidget();
    });

    wrap.appendChild(triggerBtn);

    if (collapsible) {
      const tuckBtn = el('button', {
        type: 'button',
        className: 'bd-trigger-tuck',
        'aria-label': 'Hide report button',
        title: 'Hide to edge',
      }, [svgFromMarkup(dockedSide === 'right' ? CHEVRON_RIGHT_SVG(11) : CHEVRON_LEFT_SVG(11))]);
      tuckBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setCollapsedPersisted(true);
      });
      wrap.appendChild(tuckBtn);
    }

    if (draggable) {
      wrap.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        if ((e.target as HTMLElement).closest('.bd-trigger-tuck')) return;
        const rect = wrap.getBoundingClientRect();
        const startX = e.clientX;
        const startY = e.clientY;
        const originX = rect.left;
        const originY = rect.top;
        const pointerId = e.pointerId;
        let moved = false;

        const onMove = (me: PointerEvent) => {
          if (me.pointerId !== pointerId) return;
          const dx = me.clientX - startX;
          const dy = me.clientY - startY;
          if (!moved && Math.hypot(dx, dy) < 6) return;
          moved = true;
          wrap.setAttribute('data-dragging', 'true');
          wrap.setAttribute('data-position', 'custom');
          const nextX = Math.max(8, Math.min(window.innerWidth - (wrap.offsetWidth || 120) - 8, originX + dx));
          const nextY = Math.max(8, Math.min(window.innerHeight - (wrap.offsetHeight || 40) - 8, originY + dy));
          dragPos = { x: nextX, y: nextY };
          wrap.style.left = `${nextX}px`;
          wrap.style.top = `${nextY}px`;
          wrap.style.right = 'auto';
          wrap.style.bottom = 'auto';
          wrap.style.transform = 'none';
        };

        const cleanup = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          cleanupDragListeners = null;
        };

        const onUp = (ue: PointerEvent) => {
          if (ue.pointerId !== pointerId) return;
          cleanup();
          wrap.removeAttribute('data-dragging');
          if (moved) {
            suppressClick = true;
            setTimeout(() => {
              suppressClick = false;
            }, 0);
            if (dragPos) {
              try {
                window.localStorage.setItem(posStorageKey, JSON.stringify(dragPos));
              } catch {
                // Ignore storage errors.
              }
            }
            render();
          }
        };

        cleanupDragListeners?.();
        cleanupDragListeners = cleanup;
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });

      wrap.addEventListener('dblclick', () => {
        dragPos = null;
        try {
          window.localStorage.removeItem(posStorageKey);
        } catch {
          // Ignore storage errors.
        }
        render();
      });
    }

    mount.appendChild(wrap);
  };

  const renderModal = () => {
    const backdrop = el('div', {
      className: 'bd-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'bd-dialog-title',
    });
    backdrop.addEventListener('mousedown', (e) => {
      if (e.target === backdrop) requestClose();
    });
    backdrop.addEventListener('paste', (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const images: File[] = [];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) images.push(f);
        }
      }
      if (images.length > 0) {
        e.preventDefault();
        void handleFiles(images);
      }
    });

    const dialog = el('div', { className: 'bd-dialog' });
    const closeBtn = el('button', {
      type: 'button',
      className: 'bd-icon-btn',
      'aria-label': 'Close',
      textContent: '✕',
    });
    closeBtn.addEventListener('click', requestClose);

    const header = el('div', { className: 'bd-header' }, [
      el('div', { className: 'bd-title-wrap' }, [
        el('div', { className: 'bd-badge', 'aria-hidden': 'true' }, [svgFromMarkup(BUG_ICON_SVG(15))]),
        el('div', {}, [
          el('h2', { id: 'bd-dialog-title', className: 'bd-heading', textContent: dialogTitle }),
          el('p', { className: 'bd-subheading', textContent: dialogSubtitle }),
        ]),
      ]),
      closeBtn,
    ]);
    dialog.appendChild(header);

    if (submitResult) {
      const success = el('div', { className: 'bd-success', role: 'status', 'aria-live': 'polite' }, [
        el('div', { className: 'bd-success-icon', 'aria-hidden': 'true' }, [svgFromMarkup(CHECK_ICON_SVG)]),
        el('h3', { className: 'bd-success-title', textContent: successTitle }),
        el('p', { className: 'bd-success-desc', textContent: successMessage }),
      ]);

      if (showReference) {
        const copyTag = el('span', {
          className: 'bd-ref-pill-tag',
          textContent: copiedRef ? 'Copied!' : 'Copy',
        });
        if (copiedRef) copyTag.style.color = 'var(--bd-success)';
        const refBtn = el('button', { type: 'button', className: 'bd-ref-pill', title: 'Copy reference ID' }, [
          el('span', { className: 'bd-ref-pill-tag', textContent: 'Ref' }),
          el('span', { textContent: submitResult.id }),
          submitResult.issueNumber !== undefined
            ? el('span', { className: 'bd-ref-pill-tag', textContent: `#${submitResult.issueNumber}` })
            : null,
          copyTag,
        ]);
        refBtn.addEventListener('click', () => {
          void navigator.clipboard?.writeText(submitResult!.id);
          copiedRef = true;
          render();
          setTimeout(() => {
            copiedRef = false;
            if (isOpen && submitResult) render();
          }, 1800);
        });
        success.appendChild(refBtn);
      }

      if (submitResult.issueUrl) {
        const link = el('a', {
          href: submitResult.issueUrl,
          target: '_blank',
          rel: 'noreferrer',
          className: 'bd-btn bd-btn--sm',
          textContent: 'View Issue',
        });
        link.style.textDecoration = 'none';
        link.style.marginTop = '4px';
        success.appendChild(link);
      }

      const anotherBtn = el('button', { type: 'button', className: 'bd-btn', textContent: 'Report another' });
      anotherBtn.addEventListener('click', () => {
        resetForm();
        render();
      });
      const doneBtn = el('button', { type: 'button', className: 'bd-btn bd-btn--primary', textContent: 'Done' });
      doneBtn.addEventListener('click', closeImmediately);
      const actions = el('div', { className: 'bd-editor-group' }, [anotherBtn, doneBtn]);
      actions.style.marginTop = '14px';
      success.appendChild(actions);

      dialog.appendChild(el('div', { className: 'bd-body' }, [success]));
      backdrop.appendChild(dialog);
      mount.appendChild(backdrop);
      return;
    }

    const form = el('form', { className: 'bd-form' });
    const body = el('div', { className: 'bd-body' });

    const hpInput = el('input', {
      type: 'text',
      name: 'website',
      tabindex: '-1',
      autocomplete: 'off',
      className: 'bd-honeypot',
      'aria-hidden': 'true',
    });
    hpInput.value = honeypot;
    hpInput.addEventListener('input', () => {
      honeypot = hpInput.value;
    });

    const titleInput = el('input', {
      id: 'bd-title',
      type: 'text',
      required: true,
      minlength: 3,
      maxlength: 200,
      className: 'bd-input',
      placeholder: 'Short summary of the problem',
    });
    titleInput.value = title;
    titleInput.addEventListener('input', () => {
      title = titleInput.value;
      scheduleSaveDraft();
    });

    const descInput = el('textarea', {
      id: 'bd-description',
      required: true,
      minlength: 5,
      maxlength: 10000,
      className: 'bd-textarea',
      placeholder: 'Describe what you saw and what you expected…',
    });
    descInput.value = description;
    descInput.addEventListener('input', () => {
      description = descInput.value;
      scheduleSaveDraft();
    });

    const catGroup = el('div', { className: 'bd-chips', role: 'radiogroup', 'aria-label': 'Category' });
    for (const c of CATEGORIES) {
      const btn = el('button', {
        type: 'button',
        role: 'radio',
        'aria-checked': String(category === c.value),
        className: `bd-chip ${category === c.value ? 'bd-chip--active' : ''}`,
        textContent: c.label,
      });
      btn.addEventListener('click', () => {
        category = c.value;
        scheduleSaveDraft();
        render();
      });
      catGroup.appendChild(btn);
    }

    body.append(
      hpInput,
      el('div', { className: 'bd-field' }, [
        el('label', { className: 'bd-label', for: 'bd-title', textContent: 'Summary' }),
        titleInput,
      ]),
      el('div', { className: 'bd-field' }, [
        el('label', { className: 'bd-label', for: 'bd-description', textContent: 'What happened?' }),
        descInput,
      ]),
      el('div', { className: 'bd-field' }, [
        el('span', { className: 'bd-label', textContent: 'Category' }),
        catGroup,
      ]),
    );

    if (showSeverity) {
      const sevGroup = el('div', { className: 'bd-chips', role: 'radiogroup', 'aria-label': 'Severity' });
      for (const s of SEVERITIES) {
        const btn = el('button', {
          type: 'button',
          role: 'radio',
          'aria-checked': String(severity === s.value),
          className: `bd-chip ${severity === s.value ? 'bd-chip--active' : ''}`,
          textContent: s.label,
        });
        btn.addEventListener('click', () => {
          severity = s.value;
          render();
        });
        sevGroup.appendChild(btn);
      }
      body.appendChild(
        el('div', { className: 'bd-field' }, [
          el('span', { className: 'bd-label', textContent: 'Severity' }),
          sevGroup,
        ]),
      );
    }

    const nameInput = el('input', {
      id: 'bd-name',
      type: 'text',
      className: 'bd-input',
      placeholder: 'Your name',
    });
    nameInput.value = reporterName;
    nameInput.addEventListener('input', () => {
      reporterName = nameInput.value;
      scheduleSaveDraft();
    });
    const emailInput = el('input', {
      id: 'bd-email',
      type: 'email',
      className: 'bd-input',
      placeholder: 'you@example.com',
    });
    emailInput.value = reporterEmail;
    emailInput.addEventListener('input', () => {
      reporterEmail = emailInput.value;
      scheduleSaveDraft();
    });
    body.appendChild(
      el('div', { className: 'bd-row' }, [
        el('div', { className: 'bd-field' }, [
          el('label', { className: 'bd-label', for: 'bd-name' }, [
            'Name ',
            el('span', { className: 'bd-optional', textContent: '(optional)' }),
          ]),
          nameInput,
        ]),
        el('div', { className: 'bd-field' }, [
          el('label', { className: 'bd-label', for: 'bd-email' }, [
            'Email ',
            el('span', { className: 'bd-optional', textContent: '(optional)' }),
          ]),
          emailInput,
        ]),
      ]),
    );

    const dropzone = el('div', { className: 'bd-dropzone' });
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('bd-dropzone--active');
    });
    dropzone.addEventListener('dragleave', () => {
      dropzone.classList.remove('bd-dropzone--active');
    });
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('bd-dropzone--active');
      if (e.dataTransfer?.files?.length) void handleFiles(e.dataTransfer.files);
    });

    const maxReached = screenshots.length >= maxShots;
    const fileInput = el('input', {
      type: 'file',
      accept: 'image/png,image/jpeg,image/webp',
      multiple: true,
      hidden: true,
    });
    fileInput.addEventListener('change', () => {
      if (fileInput.files) {
        void handleFiles(fileInput.files);
        fileInput.value = '';
      }
    });

    const captureBtn = el('button', {
      type: 'button',
      className: 'bd-btn bd-btn--sm',
      disabled: capturing || maxReached,
      textContent: capturing ? 'Capturing…' : 'Capture Page',
    });
    captureBtn.addEventListener('click', async () => {
      captureSource = 'modal';
      errorMsg = null;
      isOpen = false;
      capturing = true;
      render();
      try {
        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        const shot = await captureDomScreenshot();
        addScreenshotWithContext(shot, true, false);
      } catch {
        errorMsg = 'Could not capture this page automatically. Try "Screen" or upload an image.';
      } finally {
        capturing = false;
        isOpen = true;
        render();
      }
    });

    const areaBtn = el('button', {
      type: 'button',
      className: 'bd-btn bd-btn--sm',
      disabled: capturing || maxReached,
      textContent: 'Select Area',
    });
    areaBtn.addEventListener('click', () => {
      captureSource = 'modal';
      errorMsg = null;
      isOpen = false;
      selectingArea = true;
      render();
    });

    const screenBtn = el('button', {
      type: 'button',
      className: 'bd-btn bd-btn--sm',
      disabled: capturing || maxReached,
      textContent: 'Screen',
    });
    screenBtn.addEventListener('click', async () => {
      errorMsg = null;
      isOpen = false;
      capturing = true;
      render();
      try {
        const shot = await captureScreenScreenshot();
        addScreenshotWithContext(shot, true, false);
      } catch (err) {
        errorMsg = formatScreenCaptureError(err);
      } finally {
        capturing = false;
        isOpen = true;
        render();
      }
    });

    const uploadBtn = el('button', {
      type: 'button',
      className: 'bd-btn bd-btn--sm',
      disabled: maxReached,
      textContent: 'Upload',
    });
    uploadBtn.addEventListener('click', () => fileInput.click());

    const multiPageBtn = el('button', {
      type: 'button',
      className: 'bd-btn bd-btn--sm',
      disabled: capturing || maxReached,
      textContent: 'Capture another page',
      title: 'Minimize report to navigate to another page and capture more screenshots',
    });
    multiPageBtn.addEventListener('click', minimizeForCapture);

    dropzone.append(
      el('div', { className: 'bd-shot-actions' }, [
        captureBtn,
        areaBtn,
        screenBtn,
        uploadBtn,
        multiPageBtn,
        fileInput,
      ]),
      el('p', {
        className: 'bd-dropzone-hint',
        textContent:
          'Drag & drop, press Ctrl+V to paste, or click "Capture another page" to keep this draft while navigating.',
      }),
    );

    if (screenshots.length > 0) {
      const grid = el('div', { className: 'bd-shot-grid' });
      grid.style.marginTop = '10px';
      screenshots.forEach((shot, idx) => {
        const annotateBtn = el('button', {
          type: 'button',
          className: 'bd-shot-mini-btn',
          textContent: 'Annotate',
        });
        annotateBtn.addEventListener('click', () => {
          editingShotId = shot.id;
          render();
        });
        const removeBtn = el('button', {
          type: 'button',
          className: 'bd-shot-mini-btn bd-shot-mini-btn--danger',
          'aria-label': `Remove ${shot.filename}`,
          textContent: '✕',
        });
        removeBtn.addEventListener('click', () => {
          screenshots = screenshots.filter((s) => s.id !== shot.id);
          scheduleSaveDraft();
          render();
        });

        let reorderGroup: HTMLElement | null = null;
        if (screenshots.length > 1) {
          const leftBtn = el('button', {
            type: 'button',
            className: 'bd-shot-mini-btn',
            'aria-label': `Move screenshot ${idx + 1} earlier`,
            disabled: idx === 0,
            textContent: '←',
          });
          leftBtn.addEventListener('click', () => moveScreenshot(idx, -1));
          const rightBtn = el('button', {
            type: 'button',
            className: 'bd-shot-mini-btn',
            'aria-label': `Move screenshot ${idx + 1} later`,
            disabled: idx === screenshots.length - 1,
            textContent: '→',
          });
          rightBtn.addEventListener('click', () => moveScreenshot(idx, 1));
          reorderGroup = el('div', { className: 'bd-shot-reorder' }, [leftBtn, rightBtn]);
        }

        const captionInput = el('input', {
          type: 'text',
          className: 'bd-shot-caption',
          maxlength: BUGDROP_CONSTANTS.MAX_SCREENSHOT_CAPTION_LENGTH,
          placeholder: 'Add short note (optional)',
          'aria-label': `Caption for screenshot ${idx + 1}`,
        });
        captionInput.value = shot.caption ?? '';
        captionInput.addEventListener('input', () => {
          screenshots = screenshots.map((s) =>
            s.id === shot.id ? { ...s, caption: captionInput.value } : s,
          );
          scheduleSaveDraft();
        });

        const pathEl = shot.pagePath
          ? el('span', {
              className: 'bd-shot-path',
              title: shot.pageUrl || shot.pagePath,
              textContent:
                shot.pagePath +
                (typeof shot.stepIndex === 'number' && shot.stepIndex > 0
                  ? ` · step ${shot.stepIndex}`
                  : ''),
            })
          : null;

        grid.appendChild(
          el('div', { className: 'bd-shot-item' }, [
            el('div', { className: 'bd-shot-card' }, [
              el('img', { src: shot.dataUrl, alt: shot.caption || shot.filename }),
              el('div', { className: 'bd-shot-top' }, [
                el('span', { className: 'bd-shot-index', textContent: `#${idx + 1}` }),
                reorderGroup,
              ]),
              el('div', { className: 'bd-shot-overlay' }, [annotateBtn, removeBtn]),
            ]),
            el('div', { className: 'bd-shot-meta' }, [pathEl, captionInput]),
          ]),
        );
      });
      dropzone.appendChild(grid);
    }

    body.appendChild(
      el('div', { className: 'bd-field' }, [
        el('label', { className: 'bd-label' }, [
          'Screenshots ',
          el('span', {
            className: 'bd-optional',
            textContent: `(${screenshots.length}/${maxShots})`,
          }),
        ]),
        dropzone,
      ]),
    );

    const infoParts: string[] = [];
    if (consoleErrors.length > 0) infoParts.push(`${consoleErrors.length} error${consoleErrors.length === 1 ? '' : 's'}`);
    if (networkErrors.length > 0) infoParts.push(`${networkErrors.length} failed req`);
    if (breadcrumbs.length > 0) infoParts.push(`${breadcrumbs.length} steps`);
    const detailsToggle = el('button', { type: 'button', className: 'bd-details-toggle' }, [
      el('span', {
        textContent: `Page & browser info included${infoParts.length > 0 ? ` (${infoParts.join(' · ')})` : ''}`,
      }),
      el('span', { textContent: showDetails ? 'Hide' : 'View' }),
    ]);
    detailsToggle.addEventListener('click', () => {
      showDetails = !showDetails;
      render();
    });
    const detailsBox = el('div', { className: 'bd-details' }, [detailsToggle]);
    if (showDetails) {
      detailsBox.appendChild(
        el('pre', {
          className: 'bd-details-pre',
          textContent: JSON.stringify(
            {
              url: envInfo.url,
              viewport: `${envInfo.viewport.width}x${envInfo.viewport.height}`,
              userAgent: envInfo.userAgent,
              timestamp: envInfo.timestamp,
              consoleErrors,
              networkErrors,
              breadcrumbs,
            },
            null,
            2,
          ),
        }),
      );
    }
    body.appendChild(detailsBox);
    form.appendChild(body);

    if (confirmDiscard) {
      const keepBtn = el('button', {
        type: 'button',
        className: 'bd-btn bd-btn--sm',
        textContent: 'Keep editing',
      });
      keepBtn.addEventListener('click', () => {
        confirmDiscard = false;
        render();
      });
      const saveDraftBtn = el('button', {
        type: 'button',
        className: 'bd-btn bd-btn--sm',
        textContent: 'Keep as draft',
      });
      saveDraftBtn.addEventListener('click', minimizeForCapture);
      const discardBtn = el('button', {
        type: 'button',
        className: 'bd-btn bd-btn--sm',
        textContent: 'Discard',
      });
      discardBtn.style.color = 'var(--bd-danger)';
      discardBtn.style.borderColor = 'var(--bd-danger)';
      discardBtn.addEventListener('click', discardDraft);
      form.appendChild(
        el('div', { className: 'bd-draft-bar', role: 'alertdialog', 'aria-label': 'Discard draft confirmation' }, [
          el('span', {}, [
            el('strong', { textContent: 'Discard this draft?' }),
            ' Keep it minimized to capture another page, or clear it.',
          ]),
          el('div', { className: 'bd-editor-group' }, [keepBtn, saveDraftBtn, discardBtn]),
        ]),
      );
    }

    if (errorMsg) {
      const wrap = el('div', {}, [el('div', { className: 'bd-alert bd-alert--error', role: 'alert', textContent: errorMsg })]);
      wrap.style.padding = '10px 20px';
      wrap.style.borderTop = '1px solid var(--bd-border)';
      wrap.style.background = 'var(--bd-bg)';
      wrap.style.flexShrink = '0';
      form.appendChild(wrap);
    }

    const cancelBtn = el('button', {
      type: 'button',
      className: 'bd-btn',
      disabled: submitting,
      textContent: 'Cancel',
    });
    cancelBtn.addEventListener('click', requestClose);

    const submitBtn = el('button', {
      type: 'submit',
      className: 'bd-btn bd-btn--primary',
      disabled: submitting,
    }, submitting ? [el('span', { className: 'bd-spinner', 'aria-hidden': 'true' }), 'Sending…'] : ['Send report']);

    form.appendChild(
      el('div', { className: 'bd-footer' }, [
        el('span', { className: 'bd-hint', textContent: showBranding ? 'Powered by BugDrop' : '' }),
        el('div', { className: 'bd-editor-group' }, [cancelBtn, submitBtn]),
      ]),
    );

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (submitting) return;
      if (title.trim().length < 3) {
        errorMsg = 'Please enter a short summary (at least 3 characters).';
        render();
        (mount.querySelector('#bd-title') as HTMLInputElement | null)?.focus();
        return;
      }
      if (description.trim().length < 5) {
        errorMsg = 'Please tell us a little more about what happened.';
        render();
        return;
      }
      submitting = true;
      errorMsg = null;
      confirmDiscard = false;
      render();
      try {
        const turnstileToken = options.getTurnstileToken
          ? await options.getTurnstileToken()
          : undefined;
        const diag = getMergedDiagnostics();
        const result = await client.submitReport({
          title: title.trim(),
          description: description.trim(),
          category,
          severity,
          reporter:
            reporterName.trim() || reporterEmail.trim()
              ? { name: reporterName.trim() || undefined, email: reporterEmail.trim() || undefined }
              : undefined,
          environment: envInfo,
          consoleErrors: diag.nextConsole,
          networkErrors: diag.nextNetwork,
          breadcrumbs: diag.nextBreadcrumbs,
          screenshots,
          honeypot: honeypot || undefined,
          turnstileToken,
          metadata: options.metadata,
        });
        resetForm();
        submitResult = result;
        options.onSuccess?.(result);
      } catch (err) {
        logSetupHint(err);
        errorMsg = formatFriendlyError(err);
        options.onError?.(err instanceof Error ? err : new Error(errorMsg));
      } finally {
        submitting = false;
        render();
      }
    });

    dialog.appendChild(form);
    backdrop.appendChild(dialog);
    mount.appendChild(backdrop);
  };

  const render = () => {
    mount.replaceChildren();
    if (isRouteExcluded()) {
      host.style.display = 'none';
      return;
    }
    host.style.display = '';
    renderTrigger();
    renderCaptureBar();

    if (selectingArea) {
      mount.appendChild(
        createAreaSelector({
          onCancel: () => {
            selectingArea = false;
            if (captureSource === 'bar') minimized = true;
            else isOpen = true;
            render();
          },
          onSelect: async (rect) => {
            const fromBar = captureSource === 'bar';
            selectingArea = false;
            capturing = true;
            errorMsg = null;
            render();
            try {
              window.getSelection()?.removeAllRanges();
              await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
              const full = await captureDomScreenshot();
              const dpr = Math.min(window.devicePixelRatio || 1, 2);
              const scaleX = full.width / document.documentElement.clientWidth || dpr;
              const scaleY = full.height / window.innerHeight || dpr;
              const cropped = await cropScreenshot(full, {
                x: rect.x * scaleX,
                y: rect.y * scaleY,
                width: rect.width * scaleX,
                height: rect.height * scaleY,
              });
              addScreenshotWithContext(cropped, !fromBar, fromBar);
            } catch {
              const msg = 'Could not capture the selected area. Try "Screen" or upload an image.';
              if (fromBar) showBarFeedback(msg, false);
              else errorMsg = msg;
            } finally {
              capturing = false;
              if (fromBar) minimized = true;
              else isOpen = true;
              render();
            }
          },
        }),
      );
      return;
    }

    if (isOpen && editingShotId) {
      const targetShot = screenshots.find((s) => s.id === editingShotId);
      if (targetShot) {
        mount.appendChild(
          createAnnotationEditor({
            screenshot: targetShot,
            onCancel: () => {
              editingShotId = null;
              render();
            },
            onSave: (updated) => {
              screenshots = screenshots.map((s) =>
                s.id === targetShot.id
                  ? {
                      ...s,
                      ...updated,
                      id: targetShot.id,
                      capturedAt: s.capturedAt,
                      pageUrl: s.pageUrl,
                      pagePath: s.pagePath,
                      caption: s.caption,
                      stepIndex: s.stepIndex,
                    }
                  : s,
              );
              editingShotId = null;
              scheduleSaveDraft();
              render();
            },
          }),
        );
        return;
      }
      editingShotId = null;
    }

    if (isOpen) {
      renderModal();
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!keyboardShortcut || isRouteExcluded()) return;
    if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      if (isOpen) requestClose();
      else openWidget();
    } else if (e.key === 'Escape') {
      if (selectingArea) {
        selectingArea = false;
        if (captureSource === 'bar') minimized = true;
        else isOpen = true;
        render();
      } else if (editingShotId) {
        editingShotId = null;
        render();
      } else if (isOpen) {
        requestClose();
      }
    }
  };
  const onRouteChange = () => render();
  const origPushState = typeof history !== 'undefined' ? history.pushState : null;
  const origReplaceState = typeof history !== 'undefined' ? history.replaceState : null;
  if (excludePaths && excludePaths.length > 0 && typeof history !== 'undefined') {
    history.pushState = function bugdropVanillaPush(...args) {
      const result = origPushState!.apply(this, args);
      onRouteChange();
      return result;
    };
    history.replaceState = function bugdropVanillaReplace(...args) {
      const result = origReplaceState!.apply(this, args);
      onRouteChange();
      return result;
    };
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);
  }

  window.addEventListener('keydown', onKeyDown);

  render();

  void purgeStaleDrafts();
  void loadDraft(options.projectKey).then(async (draft) => {
    if (destroyed) return;
    if (
      draft &&
      (draft.minimized ||
        draft.title.trim().length > 0 ||
        draft.description.trim().length > 0 ||
        draft.screenshots.length > 0)
    ) {
      const restoredShots = await hydrateDraftScreenshots(draft.screenshots);
      if (destroyed) return;
      draftId = draft.id;
      title = draft.title;
      description = draft.description;
      category = draft.category;
      severity = draft.severity;
      reporterName = draft.reporterName;
      reporterEmail = draft.reporterEmail;
      envInfo = draft.envInfo;
      baseConsoleErrors = draft.consoleErrors ?? [];
      baseNetworkErrors = draft.networkErrors ?? [];
      baseBreadcrumbs = draft.breadcrumbs ?? [];
      consoleErrors = draft.consoleErrors ?? [];
      networkErrors = draft.networkErrors ?? [];
      breadcrumbs = draft.breadcrumbs ?? [];
      screenshots = restoredShots;
      isOpen = false;
      minimized = true;
      render();
    }
    draftLoaded = true;
  });

  return {
    open: openWidget,
    close: closeImmediately,
    reportError: (error, opts) =>
      client.reportError(error, {
        ...opts,
        reporter:
          options.defaultReporter?.name || options.defaultReporter?.email
            ? options.defaultReporter
            : undefined,
        metadata: { ...options.metadata, ...opts?.metadata },
        consoleErrors: captureConsoleErrors ? consoleBuffer.getEntries() : undefined,
        networkErrors: captureNetworkErrors ? networkBuffer.getEntries() : undefined,
        breadcrumbs: captureBreadcrumbs ? breadcrumbBuffer.getEntries() : undefined,
      }),
    destroy: () => {
      destroyed = true;
      if (saveTimer) clearTimeout(saveTimer);
      if (toastTimer) clearTimeout(toastTimer);
      if (flashTimer) clearTimeout(flashTimer);
      cleanupDragListeners?.();
      cleanupBarDragListeners?.();
      window.removeEventListener('keydown', onKeyDown);
      if (excludePaths && excludePaths.length > 0 && typeof history !== 'undefined') {
        if (origPushState) history.pushState = origPushState;
        if (origReplaceState) history.replaceState = origReplaceState;
        window.removeEventListener('popstate', onRouteChange);
        window.removeEventListener('hashchange', onRouteChange);
      }
      themeMq?.removeEventListener('change', onThemeChange);
      uninstallConsoleBuffer?.();
      uninstallNetworkBuffer?.();
      uninstallBreadcrumbBuffer?.();
      host.remove();
    },
  };
}
