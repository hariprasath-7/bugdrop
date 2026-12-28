import {
  BreadcrumbBuffer,
  BUGDROP_CONSTANTS,
  BUGDROP_SHADOW_CSS,
  BugDropApiError,
  BugDropClient,
  captureDomScreenshot,
  captureScreenScreenshot,
  collectEnvironmentInfo,
  ConsoleErrorBuffer,
  cropScreenshot,
  fileToScreenshot,
  matchesExcludePath,
  NetworkErrorBuffer,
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
    return err.message;
  }
  if (err instanceof TypeError) {
    return 'Could not reach the feedback service. Please check your connection and try again.';
  }
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

function logSetupHint(err: unknown): void {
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

  const posStorageKey = `bugdrop:trigger-pos:${options.projectKey}`;
  const collapseStorageKey = `bugdrop:trigger-collapsed:${options.projectKey}`;

  let isOpen = options.defaultOpen ?? false;
  let selectingArea = false;
  let editingShotId: string | null = null;
  let confirmDiscard = false;
  let collapsed = false;
  let dragPos: { x: number; y: number } | null = null;
  let suppressClick = false;
  let cleanupDragListeners: (() => void) | null = null;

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

  const resetForm = () => {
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
    errorMsg = null;
    submitResult = null;
    copiedRef = false;
  };

  const openWidget = () => {
    if (isRouteExcluded()) return;
    envInfo = collectEnvironmentInfo();
    consoleErrors = captureConsoleErrors ? consoleBuffer.getEntries() : [];
    networkErrors = captureNetworkErrors ? networkBuffer.getEntries() : [];
    breadcrumbs = captureBreadcrumbs ? breadcrumbBuffer.getEntries() : [];
    errorMsg = null;
    submitResult = null;
    confirmDiscard = false;
    copiedRef = false;
    isOpen = true;
    render();
    setTimeout(() => {
      (mount.querySelector('#bd-title') as HTMLInputElement | null)?.focus();
    }, 30);
  };

  const closeImmediately = () => {
    isOpen = false;
    selectingArea = false;
    editingShotId = null;
    confirmDiscard = false;
    render();
  };

  const requestClose = () => {
    if (hasDraft()) {
      confirmDiscard = true;
      render();
      return;
    }
    closeImmediately();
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
      if (screenshots.length >= BUGDROP_CONSTANTS.MAX_SCREENSHOTS) {
        errorMsg = `Maximum of ${BUGDROP_CONSTANTS.MAX_SCREENSHOTS} screenshots reached.`;
        break;
      }
      try {
        const shot = await fileToScreenshot(file);
        screenshots = [...screenshots, shot];
      } catch (err) {
        errorMsg = err instanceof Error ? err.message : 'Could not load that image file.';
      }
    }
    render();
  };

  const renderTrigger = () => {
    if (hideTrigger || isOpen || selectingArea) return;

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

    const maxReached = screenshots.length >= BUGDROP_CONSTANTS.MAX_SCREENSHOTS;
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
      errorMsg = null;
      isOpen = false;
      capturing = true;
      render();
      try {
        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        const shot = await captureDomScreenshot();
        screenshots = [...screenshots, shot];
        editingShotId = shot.id;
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
        screenshots = [...screenshots, shot];
        editingShotId = shot.id;
      } catch {
        errorMsg = 'Screen capture was cancelled or is not available in this browser.';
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

    dropzone.append(
      el('div', { className: 'bd-shot-actions' }, [captureBtn, areaBtn, screenBtn, uploadBtn, fileInput]),
      el('p', {
        className: 'bd-dropzone-hint',
        textContent: 'Drag & drop an image here or press Ctrl+V to paste a screenshot.',
      }),
    );

    if (screenshots.length > 0) {
      const grid = el('div', { className: 'bd-shot-grid' });
      grid.style.marginTop = '10px';
      for (const shot of screenshots) {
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
          render();
        });
        grid.appendChild(
          el('div', { className: 'bd-shot-card' }, [
            el('img', { src: shot.dataUrl, alt: shot.filename }),
            el('div', { className: 'bd-shot-overlay' }, [annotateBtn, removeBtn]),
          ]),
        );
      }
      dropzone.appendChild(grid);
    }

    body.appendChild(
      el('div', { className: 'bd-field' }, [
        el('label', { className: 'bd-label' }, [
          'Screenshots ',
          el('span', {
            className: 'bd-optional',
            textContent: `(${screenshots.length}/${BUGDROP_CONSTANTS.MAX_SCREENSHOTS})`,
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
      const discardBtn = el('button', {
        type: 'button',
        className: 'bd-btn bd-btn--sm',
        textContent: 'Discard',
      });
      discardBtn.style.color = 'var(--bd-danger)';
      discardBtn.style.borderColor = 'var(--bd-danger)';
      discardBtn.addEventListener('click', () => {
        resetForm();
        closeImmediately();
      });
      form.appendChild(
        el('div', { className: 'bd-draft-bar', role: 'alertdialog', 'aria-label': 'Discard draft confirmation' }, [
          el('span', {}, [el('strong', { textContent: 'Discard this draft?' }), ' Your message will be cleared.']),
          el('div', { className: 'bd-editor-group' }, [keepBtn, discardBtn]),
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
          consoleErrors,
          networkErrors,
          breadcrumbs,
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

    if (selectingArea) {
      mount.appendChild(
        createAreaSelector({
          onCancel: () => {
            selectingArea = false;
            isOpen = true;
            render();
          },
          onSelect: async (rect) => {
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
              screenshots = [...screenshots, cropped];
              editingShotId = cropped.id;
            } catch {
              errorMsg = 'Could not capture the selected area. Try "Screen" or upload an image.';
            } finally {
              capturing = false;
              isOpen = true;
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
                s.id === targetShot.id ? { ...updated, id: targetShot.id } : s,
              );
              editingShotId = null;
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
        isOpen = true;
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
      cleanupDragListeners?.();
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
