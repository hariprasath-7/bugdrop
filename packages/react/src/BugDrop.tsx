'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  BreadcrumbBuffer,
  BUGDROP_CONSTANTS,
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
  type BugDropPosition,
  type BugDropSubmitResult,
  type BugDropTheme,
  type ConsoleErrorEntry,
  type EnvironmentInfo,
  type NetworkErrorEntry,
  type ScreenshotItem,
} from '@bugdrop-js/core';
import { AnnotationEditor } from './AnnotationEditor';
import { AreaSelector } from './AreaSelector';
import { ShadowPortal } from './ShadowPortal';

export interface BugDropProps {
  /** Base URL of your BugDrop server (e.g. "https://bugdrop-server.vercel.app"). */
  endpoint: string;
  /** Project key registered in the BugDrop Dashboard (https://bugdrop-dashboard.vercel.app) or bugdrop-server. Never invent a placeholder key. */
  projectKey: string;
  /** Floating button position. Defaults to "bottom-left". */
  position?: BugDropPosition;
  /** Color theme. Defaults to "auto" (follows system preference). */
  theme?: BugDropTheme;
  /** Custom primary accent color (hex/CSS color). */
  accentColor?: string;
  /** Label shown on the default floating button. */
  buttonLabel?: string;
  /** Modal heading copy. Defaults to "Report an issue". */
  dialogTitle?: string;
  /** Modal subheading copy. Defaults to "Help us improve by sharing what happened." */
  dialogSubtitle?: string;
  /** Success screen heading. Defaults to "Thanks for letting us know!" */
  successTitle?: string;
  /** Success screen message. Defaults to "We received your report and will take a look shortly." */
  successMessage?: string;
  /** Show the opaque random reference ticket ID on success. Defaults to false (still passed to onSuccess). */
  showReference?: boolean;
  /** Show the Severity selector chips. Defaults to false for cleaner public-facing forms. */
  showSeverity?: boolean;
  /** Show the subtle "Powered by BugDrop" footer credit. Defaults to true. */
  showBranding?: boolean;
  /** Start with the dialog open. */
  defaultOpen?: boolean;
  /** Enable Alt+Shift+B keyboard shortcut. Defaults to true. */
  keyboardShortcut?: boolean;
  /** Enable/disable the widget cleanly (e.g. `enabled={Boolean(user)}`). Defaults to true. */
  enabled?: boolean;
  /** Hide the widget on matching paths (exact `/login`, wildcard `/auth/*`, or RegExp). */
  excludePaths?: Array<string | RegExp>;
  /** Opt-in capture of console.error and unhandledrejection entries. Defaults to true. */
  captureConsoleErrors?: boolean;
  /** Capture failed fetch/XHR metadata (status >= 400 or network error; no bodies/headers). Defaults to true. */
  captureNetworkErrors?: boolean;
  /** Capture recent route changes and safe clicks (never form input values). Defaults to true. */
  captureBreadcrumbs?: boolean;
  /** Prefilled reporter name/email if your app already knows the signed-in user. */
  defaultReporter?: { name?: string; email?: string };
  /** Extra non-sensitive key/value metadata attached to every report. */
  metadata?: Record<string, string | number | boolean | null>;
  /** Allow users to drag the floating button out of the way (saved in localStorage). Defaults to true. */
  draggable?: boolean;
  /** Allow users to tuck the floating button into a slim edge tab (saved in localStorage). Defaults to true. */
  collapsible?: boolean;
  /** Optional custom trigger renderer (replaces the default floating button). */
  renderTrigger?: (props: { open: () => void; isOpen: boolean }) => ReactNode;
  /** Optional Cloudflare Turnstile token resolver when enabled on the server. */
  getTurnstileToken?: () => Promise<string | undefined>;
  /** Fired after a report is successfully created. */
  onSuccess?: (result: BugDropSubmitResult) => void;
  /** Fired if submitting a report fails. */
  onError?: (error: Error) => void;
}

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

function useCurrentPathname(): string {
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => setPathname(window.location.pathname);
    sync();

    const origPush = history.pushState;
    const origReplace = history.replaceState;
    history.pushState = function patchedPush(...args) {
      const res = origPush.apply(this, args);
      sync();
      return res;
    };
    history.replaceState = function patchedReplace(...args) {
      const res = origReplace.apply(this, args);
      sync();
      return res;
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);

    return () => {
      history.pushState = origPush;
      history.replaceState = origReplace;
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  return pathname;
}

export function BugDrop({
  endpoint,
  projectKey,
  position = 'bottom-left',
  theme = 'auto',
  accentColor,
  buttonLabel = 'Report issue',
  dialogTitle = 'Report an issue',
  dialogSubtitle = 'Help us improve by sharing what happened.',
  successTitle = 'Thanks for letting us know!',
  successMessage = 'We received your report and will take a look shortly.',
  showReference = false,
  showSeverity = false,
  showBranding = true,
  defaultOpen = false,
  keyboardShortcut = true,
  enabled = true,
  excludePaths,
  captureConsoleErrors = true,
  captureNetworkErrors = true,
  captureBreadcrumbs = true,
  defaultReporter,
  metadata,
  draggable = true,
  collapsible = true,
  renderTrigger,
  getTurnstileToken,
  onSuccess,
  onError,
}: BugDropProps) {
  const client = useMemo(
    () => new BugDropClient({ endpoint, projectKey }),
    [endpoint, projectKey],
  );
  const consoleBufferRef = useRef<ConsoleErrorBuffer | null>(null);
  const networkBufferRef = useRef<NetworkErrorBuffer | null>(null);
  const breadcrumbBufferRef = useRef<BreadcrumbBuffer | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);
  const pathname = useCurrentPathname();
  const isExcluded = !enabled || matchesExcludePath(pathname, excludePaths);

  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [selectingArea, setSelectingArea] = useState(false);
  const [editingShotId, setEditingShotId] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  const posStorageKey = `bugdrop:trigger-pos:${projectKey}`;
  const collapseStorageKey = `bugdrop:trigger-collapsed:${projectKey}`;
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const triggerWrapRef = useRef<HTMLDivElement | null>(null);
  const latestDragPosRef = useRef<{ x: number; y: number } | null>(null);
  const cleanupDragListenersRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedCollapsed = window.localStorage.getItem(collapseStorageKey);
      if (savedCollapsed === '1') setCollapsed(true);
      const savedPos = window.localStorage.getItem(posStorageKey);
      if (savedPos && draggable) {
        const parsed = JSON.parse(savedPos) as { x?: number; y?: number };
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          const clampedX = Math.max(8, Math.min(window.innerWidth - 56, parsed.x));
          const clampedY = Math.max(8, Math.min(window.innerHeight - 56, parsed.y));
          const pos = { x: clampedX, y: clampedY };
          latestDragPosRef.current = pos;
          setDragPos(pos);
        }
      }
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
    return () => {
      cleanupDragListenersRef.current?.();
      cleanupDragListenersRef.current = null;
    };
  }, [collapseStorageKey, draggable, posStorageKey]);

  const setCollapsedPersisted = useCallback(
    (next: boolean) => {
      if (next && latestDragPosRef.current) {
        try {
          window.localStorage.setItem(posStorageKey, JSON.stringify(latestDragPosRef.current));
        } catch {
          // Ignore storage errors.
        }
      }
      setCollapsed(next);
      try {
        window.localStorage.setItem(collapseStorageKey, next ? '1' : '0');
      } catch {
        // Ignore storage errors.
      }
    },
    [collapseStorageKey, posStorageKey],
  );

  const handleTriggerPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggable || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('.bd-trigger-tuck')) return;
    const wrap = triggerWrapRef.current;
    if (!wrap) return;

    // Never call setPointerCapture on pointerdown — that steals click from the inner <button>.
    const rect = wrap.getBoundingClientRect();
    const state = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: rect.left,
      originY: rect.top,
      moved: false,
    };
    dragStateRef.current = state;

    const onWindowMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== state.pointerId) return;
      const dx = moveEvent.clientX - state.startX;
      const dy = moveEvent.clientY - state.startY;
      if (!state.moved && Math.hypot(dx, dy) < 6) return;
      state.moved = true;
      setIsDragging(true);
      const currentWrap = triggerWrapRef.current;
      const w = currentWrap?.offsetWidth ?? 120;
      const h = currentWrap?.offsetHeight ?? 40;
      const nextX = Math.max(8, Math.min(window.innerWidth - w - 8, state.originX + dx));
      const nextY = Math.max(8, Math.min(window.innerHeight - h - 8, state.originY + dy));
      const nextPos = { x: nextX, y: nextY };
      latestDragPosRef.current = nextPos;
      setDragPos(nextPos);
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onWindowMove);
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowUp);
      cleanupDragListenersRef.current = null;
    };

    const onWindowUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== state.pointerId) return;
      cleanup();
      dragStateRef.current = null;
      if (state.moved) {
        suppressClickRef.current = true;
        setIsDragging(false);
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
        if (latestDragPosRef.current) {
          try {
            window.localStorage.setItem(posStorageKey, JSON.stringify(latestDragPosRef.current));
          } catch {
            // Ignore storage errors.
          }
        }
      }
    };

    cleanupDragListenersRef.current?.();
    cleanupDragListenersRef.current = cleanup;
    window.addEventListener('pointermove', onWindowMove);
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowUp);
  };

  const resetDragPosition = () => {
    latestDragPosRef.current = null;
    setDragPos(null);
    try {
      window.localStorage.removeItem(posStorageKey);
    } catch {
      // Ignore storage errors.
    }
  };

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<BugCategory>('bug');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [reporterName, setReporterName] = useState(defaultReporter?.name ?? '');
  const [reporterEmail, setReporterEmail] = useState(defaultReporter?.email ?? '');
  const [honeypot, setHoneypot] = useState('');
  const [screenshots, setScreenshots] = useState<ScreenshotItem[]>([]);
  const [envInfo, setEnvInfo] = useState<EnvironmentInfo>(() => collectEnvironmentInfo());
  const [consoleErrors, setConsoleErrors] = useState<ConsoleErrorEntry[]>([]);
  const [networkErrors, setNetworkErrors] = useState<NetworkErrorEntry[]>([]);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbEntry[]>([]);
  const [showDetails, setShowDetails] = useState(false);

  const [capturing, setCapturing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<BugDropSubmitResult | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const hasDraft = Boolean(
    !submitResult && (title.trim().length > 0 || description.trim().length > 0 || screenshots.length > 0),
  );

  useEffect(() => {
    if (!captureConsoleErrors || isExcluded) return;
    const buffer = new ConsoleErrorBuffer(BUGDROP_CONSTANTS.MAX_CONSOLE_ERRORS);
    consoleBufferRef.current = buffer;
    const uninstall = buffer.install();
    return () => {
      uninstall();
      consoleBufferRef.current = null;
    };
  }, [captureConsoleErrors, isExcluded]);

  useEffect(() => {
    if (!captureNetworkErrors || isExcluded) return;
    const buffer = new NetworkErrorBuffer({
      maxEntries: BUGDROP_CONSTANTS.MAX_NETWORK_ERRORS,
      ignoreUrlPrefix: endpoint,
    });
    networkBufferRef.current = buffer;
    const uninstall = buffer.install();
    return () => {
      uninstall();
      networkBufferRef.current = null;
    };
  }, [captureNetworkErrors, endpoint, isExcluded]);

  useEffect(() => {
    if (!captureBreadcrumbs || isExcluded) return;
    const buffer = new BreadcrumbBuffer(BUGDROP_CONSTANTS.MAX_BREADCRUMBS);
    breadcrumbBufferRef.current = buffer;
    const uninstall = buffer.install();
    return () => {
      uninstall();
      breadcrumbBufferRef.current = null;
    };
  }, [captureBreadcrumbs, isExcluded]);

  // Focus title field when opening the report form for snappy keyboard UX.
  useEffect(() => {
    if (isOpen && !editingShotId && !submitResult && !capturing) {
      const id = setTimeout(() => titleInputRef.current?.focus(), 40);
      return () => clearTimeout(id);
    }
  }, [capturing, editingShotId, isOpen, submitResult]);

  const openWidget = useCallback(() => {
    setEnvInfo(collectEnvironmentInfo());
    setConsoleErrors(captureConsoleErrors ? consoleBufferRef.current?.getEntries() ?? [] : []);
    setNetworkErrors(captureNetworkErrors ? networkBufferRef.current?.getEntries() ?? [] : []);
    setBreadcrumbs(captureBreadcrumbs ? breadcrumbBufferRef.current?.getEntries() ?? [] : []);
    setError(null);
    setSubmitResult(null);
    setConfirmDiscard(false);
    setCopiedRef(false);
    setIsOpen(true);
  }, [captureBreadcrumbs, captureConsoleErrors, captureNetworkErrors]);

  const closeImmediately = useCallback(() => {
    setIsOpen(false);
    setSelectingArea(false);
    setEditingShotId(null);
    setConfirmDiscard(false);
    setTimeout(() => triggerBtnRef.current?.focus(), 0);
  }, []);

  const requestClose = useCallback(() => {
    if (hasDraft) {
      setConfirmDiscard(true);
      return;
    }
    closeImmediately();
  }, [closeImmediately, hasDraft]);

  const resetForm = useCallback(() => {
    setTitle('');
    setDescription('');
    setCategory('bug');
    setSeverity('medium');
    setReporterName(defaultReporter?.name ?? '');
    setReporterEmail(defaultReporter?.email ?? '');
    setHoneypot('');
    setScreenshots([]);
    setShowDetails(false);
    setConfirmDiscard(false);
    setError(null);
    setSubmitResult(null);
    setCopiedRef(false);
  }, [defaultReporter?.email, defaultReporter?.name]);

  useEffect(() => {
    if (!keyboardShortcut || isExcluded || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        if (isOpen) {
          requestClose();
        } else {
          openWidget();
        }
      } else if (e.key === 'Escape') {
        if (selectingArea) {
          setSelectingArea(false);
        } else if (editingShotId) {
          setEditingShotId(null);
        } else if (isOpen) {
          requestClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingShotId, isExcluded, isOpen, keyboardShortcut, openWidget, requestClose, selectingArea]);

  const addScreenshot = useCallback((shot: ScreenshotItem, openInEditor = false) => {
    setScreenshots((prev) => {
      if (prev.length >= BUGDROP_CONSTANTS.MAX_SCREENSHOTS) {
        setError(`You can attach up to ${BUGDROP_CONSTANTS.MAX_SCREENSHOTS} screenshots.`);
        return prev;
      }
      return [...prev, shot];
    });
    if (openInEditor) {
      setEditingShotId(shot.id);
    }
  }, []);

  const handleCapturePage = async (areaMode = false) => {
    if (screenshots.length >= BUGDROP_CONSTANTS.MAX_SCREENSHOTS) {
      setError(`Maximum of ${BUGDROP_CONSTANTS.MAX_SCREENSHOTS} screenshots reached.`);
      return;
    }
    setError(null);
    setIsOpen(false);
    if (areaMode) {
      setSelectingArea(true);
      return;
    }
    setCapturing(true);
    try {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      const shot = await captureDomScreenshot();
      addScreenshot(shot, true);
    } catch {
      setError('Could not capture this page automatically. Try "Screen" or upload an image.');
    } finally {
      setCapturing(false);
      setIsOpen(true);
    }
  };

  const handleAreaSelected = async (rect: { x: number; y: number; width: number; height: number }) => {
    setSelectingArea(false);
    setCapturing(true);
    setError(null);
    try {
      if (typeof window !== 'undefined') {
        window.getSelection()?.removeAllRanges();
      }
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      const fullShot = await captureDomScreenshot();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const scaleX = fullShot.width / document.documentElement.clientWidth || dpr;
      const scaleY = fullShot.height / window.innerHeight || dpr;
      const cropped = await cropScreenshot(fullShot, {
        x: rect.x * scaleX,
        y: rect.y * scaleY,
        width: rect.width * scaleX,
        height: rect.height * scaleY,
      });
      addScreenshot(cropped, true);
    } catch {
      setError('Could not capture the selected area. Try "Screen" or upload an image.');
    } finally {
      setCapturing(false);
      setIsOpen(true);
    }
  };

  const handleScreenCapture = async () => {
    if (screenshots.length >= BUGDROP_CONSTANTS.MAX_SCREENSHOTS) {
      setError(`Maximum of ${BUGDROP_CONSTANTS.MAX_SCREENSHOTS} screenshots reached.`);
      return;
    }
    setError(null);
    setIsOpen(false);
    setCapturing(true);
    try {
      const shot = await captureScreenScreenshot();
      addScreenshot(shot, true);
    } catch {
      setError('Screen capture was cancelled or is not available in this browser.');
    } finally {
      setCapturing(false);
      setIsOpen(true);
    }
  };

  const handleFiles = async (files: FileList | File[]) => {
    setError(null);
    const list = Array.from(files);
    for (const file of list) {
      if (screenshots.length >= BUGDROP_CONSTANTS.MAX_SCREENSHOTS) {
        setError(`Maximum of ${BUGDROP_CONSTANTS.MAX_SCREENSHOTS} screenshots reached.`);
        break;
      }
      try {
        const shot = await fileToScreenshot(file);
        addScreenshot(shot);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load that image file.');
      }
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const images: File[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) images.push(file);
      }
    }
    if (images.length > 0) {
      e.preventDefault();
      void handleFiles(images);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer?.files?.length) {
      void handleFiles(e.dataTransfer.files);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (title.trim().length < 3) {
      setError('Please enter a short summary (at least 3 characters).');
      titleInputRef.current?.focus();
      return;
    }
    if (description.trim().length < 5) {
      setError('Please tell us a little more about what happened.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setConfirmDiscard(false);
    try {
      const turnstileToken = getTurnstileToken ? await getTurnstileToken() : undefined;
      const result = await client.submitReport({
        title: title.trim(),
        description: description.trim(),
        category,
        severity,
        reporter:
          reporterName.trim() || reporterEmail.trim()
            ? {
                name: reporterName.trim() || undefined,
                email: reporterEmail.trim() || undefined,
              }
            : undefined,
        environment: envInfo,
        consoleErrors,
        networkErrors,
        breadcrumbs,
        screenshots,
        honeypot: honeypot || undefined,
        turnstileToken,
        metadata,
      });

      // Immediately clear screenshots & draft so reopening or "Report another" is always fresh.
      setTitle('');
      setDescription('');
      setCategory('bug');
      setSeverity('medium');
      setHoneypot('');
      setScreenshots([]);
      setShowDetails(false);
      setEditingShotId(null);
      setCopiedRef(false);

      setSubmitResult(result);
      onSuccess?.(result);
    } catch (err) {
      logSetupHint(err);
      const message = formatFriendlyError(err);
      setError(message);
      onError?.(err instanceof Error ? err : new Error(message));
    } finally {
      setSubmitting(false);
    }
  };

  const editingShot = editingShotId
    ? screenshots.find((s) => s.id === editingShotId) ?? null
    : null;

  const dockedSide: 'left' | 'right' = dragPos
    ? dragPos.x < (typeof window !== 'undefined' ? window.innerWidth / 2 : 500)
      ? 'left'
      : 'right'
    : position === 'right' || position === 'bottom-right'
      ? 'right'
      : 'left';

  if (isExcluded) {
    return null;
  }

  return (
    <>
      {renderTrigger && renderTrigger({ open: openWidget, isOpen })}

      <ShadowPortal theme={theme} accentColor={accentColor}>
        {!renderTrigger && !isOpen && !selectingArea && collapsed && (
          <button
            type="button"
            className="bd-edge-tab"
            data-side={dockedSide}
            style={dragPos ? { top: `${dragPos.y}px`, bottom: 'auto' } : undefined}
            onClick={() => setCollapsedPersisted(false)}
            aria-label="Show report issue button"
            title={`Show ${buttonLabel}`}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {dockedSide === 'right' ? (
                <path d="m15 18-6-6 6-6" />
              ) : (
                <path d="m9 18 6-6-6-6" />
              )}
            </svg>
          </button>
        )}

        {!renderTrigger && !isOpen && !selectingArea && !collapsed && (
          <div
            ref={triggerWrapRef}
            className="bd-trigger-wrap"
            data-position={dragPos ? 'custom' : position}
            data-dragging={isDragging ? 'true' : undefined}
            style={
              dragPos
                ? { left: `${dragPos.x}px`, top: `${dragPos.y}px`, right: 'auto', bottom: 'auto', transform: 'none' }
                : undefined
            }
            onPointerDown={handleTriggerPointerDown}
            onDoubleClick={draggable ? resetDragPosition : undefined}
          >
            <button
              ref={triggerBtnRef}
              type="button"
              className="bd-trigger"
              data-position={position}
              onClick={() => {
                if (suppressClickRef.current) return;
                openWidget();
              }}
              aria-label={buttonLabel}
              title={`${buttonLabel}${keyboardShortcut ? ' (Alt+Shift+B)' : ''}${draggable ? ' · Drag to move' : ''}`}
            >
              <span className="bd-trigger-icon" aria-hidden="true">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m8 2 1.88 1.88" />
                  <path d="M14.12 3.88 16 2" />
                  <path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1" />
                  <path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6" />
                  <path d="M12 20v-9" />
                  <path d="M6.53 9C4.6 8.8 3 7.1 3 5" />
                  <path d="M6 13H2" />
                  <path d="M3 21c0-2.1 1.7-3.9 3.8-4" />
                  <path d="M20.97 5c0 2.1-1.6 3.8-3.5 4" />
                  <path d="M22 13h-4" />
                  <path d="M17.2 17c2.1.1 3.8 1.9 3.8 4" />
                </svg>
              </span>
              <span className="bd-trigger-label">{buttonLabel}</span>
            </button>
            {collapsible && (
              <button
                type="button"
                className="bd-trigger-tuck"
                aria-label="Hide report button"
                title="Hide to edge"
                onClick={(e) => {
                  e.stopPropagation();
                  setCollapsedPersisted(true);
                }}
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {dockedSide === 'right' ? (
                    <path d="m9 18 6-6-6-6" />
                  ) : (
                    <path d="m15 18-6-6 6-6" />
                  )}
                </svg>
              </button>
            )}
          </div>
        )}

        {selectingArea && (
          <AreaSelector
            onSelect={(rect) => void handleAreaSelected(rect)}
            onCancel={() => {
              setSelectingArea(false);
              setIsOpen(true);
            }}
          />
        )}

        {isOpen && editingShot && (
          <AnnotationEditor
            screenshot={editingShot}
            onSave={(updated) => {
              setScreenshots((prev) =>
                prev.map((s) => (s.id === editingShot.id ? { ...updated, id: editingShot.id } : s)),
              );
              setEditingShotId(null);
            }}
            onCancel={() => setEditingShotId(null)}
          />
        )}

        {isOpen && !editingShot && (
          <div
            className="bd-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bd-dialog-title"
            onPaste={handlePaste}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) requestClose();
            }}
          >
            <div className="bd-dialog">
              <div className="bd-header">
                <div className="bd-title-wrap">
                  <div className="bd-badge" aria-hidden="true">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6" />
                      <path d="M12 20v-9" />
                      <path d="M6 13H2" />
                      <path d="M22 13h-4" />
                    </svg>
                  </div>
                  <div>
                    <h2 id="bd-dialog-title" className="bd-heading">
                      {dialogTitle}
                    </h2>
                    <p className="bd-subheading">{dialogSubtitle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="bd-icon-btn"
                  onClick={requestClose}
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>

              {submitResult ? (
                <div className="bd-body">
                  <div className="bd-success" role="status" aria-live="polite">
                    <div className="bd-success-icon" aria-hidden="true">
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </div>
                    <h3 className="bd-success-title">{successTitle}</h3>
                    <p className="bd-success-desc">{successMessage}</p>
                    {showReference && (
                      <button
                        type="button"
                        className="bd-ref-pill"
                        onClick={() => {
                          void navigator.clipboard?.writeText(submitResult.id);
                          setCopiedRef(true);
                          setTimeout(() => setCopiedRef(false), 1800);
                        }}
                        title="Copy reference ID"
                      >
                        <span className="bd-ref-pill-tag">Ref</span>
                        <span>{submitResult.id}</span>
                        {submitResult.issueNumber !== undefined && (
                          <span className="bd-ref-pill-tag">#{submitResult.issueNumber}</span>
                        )}
                        <span
                          className="bd-ref-pill-tag"
                          style={{ color: copiedRef ? 'var(--bd-success)' : undefined }}
                        >
                          {copiedRef ? 'Copied!' : 'Copy'}
                        </span>
                      </button>
                    )}
                    {submitResult.issueUrl && (
                      <a
                        href={submitResult.issueUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="bd-btn bd-btn--sm"
                        style={{ textDecoration: 'none', marginTop: 4 }}
                      >
                        View Issue
                      </a>
                    )}
                    <div className="bd-editor-group" style={{ marginTop: 14 }}>
                      <button type="button" className="bd-btn" onClick={resetForm}>
                        Report another
                      </button>
                      <button
                        type="button"
                        className="bd-btn bd-btn--primary"
                        onClick={closeImmediately}
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <form className="bd-form" onSubmit={handleSubmit}>
                  <div className="bd-body">
                    <input
                      type="text"
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      className="bd-honeypot"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                      aria-hidden="true"
                    />

                    <div className="bd-field">
                      <label className="bd-label" htmlFor="bd-title">
                        Summary
                      </label>
                      <input
                        ref={titleInputRef}
                        id="bd-title"
                        type="text"
                        required
                        minLength={3}
                        maxLength={200}
                        className="bd-input"
                        placeholder="Short summary of the problem"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </div>

                    <div className="bd-field">
                      <label className="bd-label" htmlFor="bd-description">
                        What happened?
                      </label>
                      <textarea
                        id="bd-description"
                        required
                        minLength={5}
                        maxLength={10000}
                        className="bd-textarea"
                        placeholder="Describe what you saw and what you expected…"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                      />
                    </div>

                    <div className="bd-field">
                      <span className="bd-label">Category</span>
                      <div className="bd-chips" role="radiogroup" aria-label="Category">
                        {CATEGORIES.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            role="radio"
                            aria-checked={category === c.value}
                            className={`bd-chip ${category === c.value ? 'bd-chip--active' : ''}`}
                            onClick={() => setCategory(c.value)}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {showSeverity && (
                      <div className="bd-field">
                        <span className="bd-label">Severity</span>
                        <div className="bd-chips" role="radiogroup" aria-label="Severity">
                          {SEVERITIES.map((s) => (
                            <button
                              key={s.value}
                              type="button"
                              role="radio"
                              aria-checked={severity === s.value}
                              className={`bd-chip ${severity === s.value ? 'bd-chip--active' : ''}`}
                              onClick={() => setSeverity(s.value)}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="bd-row">
                      <div className="bd-field">
                        <label className="bd-label" htmlFor="bd-name">
                          Name <span className="bd-optional">(optional)</span>
                        </label>
                        <input
                          id="bd-name"
                          type="text"
                          className="bd-input"
                          placeholder="Your name"
                          value={reporterName}
                          onChange={(e) => setReporterName(e.target.value)}
                        />
                      </div>

                      <div className="bd-field">
                        <label className="bd-label" htmlFor="bd-email">
                          Email <span className="bd-optional">(optional)</span>
                        </label>
                        <input
                          id="bd-email"
                          type="email"
                          className="bd-input"
                          placeholder="you@example.com"
                          value={reporterEmail}
                          onChange={(e) => setReporterEmail(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="bd-field">
                      <label className="bd-label">
                        Screenshots{' '}
                        <span className="bd-optional">
                          ({screenshots.length}/{BUGDROP_CONSTANTS.MAX_SCREENSHOTS})
                        </span>
                      </label>
                      <div
                        className={`bd-dropzone ${isDragOver ? 'bd-dropzone--active' : ''}`}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDragOver(true);
                        }}
                        onDragLeave={() => setIsDragOver(false)}
                        onDrop={handleDrop}
                      >
                        <div className="bd-shot-actions">
                          <button
                            type="button"
                            className="bd-btn bd-btn--sm"
                            disabled={capturing || screenshots.length >= BUGDROP_CONSTANTS.MAX_SCREENSHOTS}
                            onClick={() => void handleCapturePage(false)}
                          >
                            {capturing ? 'Capturing…' : 'Capture Page'}
                          </button>
                          <button
                            type="button"
                            className="bd-btn bd-btn--sm"
                            disabled={capturing || screenshots.length >= BUGDROP_CONSTANTS.MAX_SCREENSHOTS}
                            onClick={() => void handleCapturePage(true)}
                          >
                            Select Area
                          </button>
                          <button
                            type="button"
                            className="bd-btn bd-btn--sm"
                            disabled={capturing || screenshots.length >= BUGDROP_CONSTANTS.MAX_SCREENSHOTS}
                            onClick={() => void handleScreenCapture()}
                          >
                            Screen
                          </button>
                          <button
                            type="button"
                            className="bd-btn bd-btn--sm"
                            disabled={screenshots.length >= BUGDROP_CONSTANTS.MAX_SCREENSHOTS}
                            onClick={() => fileInputRef.current?.click()}
                          >
                            Upload
                          </button>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            multiple
                            hidden
                            onChange={(e) => {
                              if (e.target.files) {
                                void handleFiles(e.target.files);
                                e.target.value = '';
                              }
                            }}
                          />
                        </div>
                        <p className="bd-dropzone-hint">
                          Drag &amp; drop an image here or press Ctrl+V to paste a screenshot.
                        </p>

                        {screenshots.length > 0 && (
                          <div className="bd-shot-grid" style={{ marginTop: 10 }}>
                            {screenshots.map((shot) => (
                              <div key={shot.id} className="bd-shot-card">
                                <img src={shot.dataUrl} alt={shot.filename} />
                                <div className="bd-shot-overlay">
                                  <button
                                    type="button"
                                    className="bd-shot-mini-btn"
                                    onClick={() => setEditingShotId(shot.id)}
                                  >
                                    Annotate
                                  </button>
                                  <button
                                    type="button"
                                    className="bd-shot-mini-btn bd-shot-mini-btn--danger"
                                    aria-label={`Remove ${shot.filename}`}
                                    onClick={() =>
                                      setScreenshots((prev) => prev.filter((s) => s.id !== shot.id))
                                    }
                                  >
                                    ✕
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="bd-details">
                      <button
                        type="button"
                        className="bd-details-toggle"
                        onClick={() => setShowDetails((prev) => !prev)}
                      >
                        <span>
                          Page &amp; browser info included
                          {(() => {
                            const parts: string[] = [];
                            if (consoleErrors.length > 0) parts.push(`${consoleErrors.length} error${consoleErrors.length === 1 ? '' : 's'}`);
                            if (networkErrors.length > 0) parts.push(`${networkErrors.length} failed req`);
                            if (breadcrumbs.length > 0) parts.push(`${breadcrumbs.length} steps`);
                            return parts.length > 0 ? ` (${parts.join(' · ')})` : '';
                          })()}
                        </span>
                        <span>{showDetails ? 'Hide' : 'View'}</span>
                      </button>
                      {showDetails && (
                        <pre className="bd-details-pre">
                          {JSON.stringify(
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
                          )}
                        </pre>
                      )}
                    </div>
                  </div>

                  {confirmDiscard && (
                    <div className="bd-draft-bar" role="alertdialog" aria-label="Discard draft confirmation">
                      <span>
                        <strong>Discard this draft?</strong> Your message will be cleared.
                      </span>
                      <div className="bd-editor-group">
                        <button
                          type="button"
                          className="bd-btn bd-btn--sm"
                          onClick={() => setConfirmDiscard(false)}
                        >
                          Keep editing
                        </button>
                        <button
                          type="button"
                          className="bd-btn bd-btn--sm"
                          style={{ color: 'var(--bd-danger)', borderColor: 'var(--bd-danger)' }}
                          onClick={() => {
                            resetForm();
                            closeImmediately();
                          }}
                        >
                          Discard
                        </button>
                      </div>
                    </div>
                  )}

                  {error && (
                    <div
                      style={{
                        padding: '10px 20px',
                        borderTop: '1px solid var(--bd-border)',
                        background: 'var(--bd-bg)',
                        flexShrink: 0,
                      }}
                    >
                      <div className="bd-alert bd-alert--error" role="alert">
                        {error}
                      </div>
                    </div>
                  )}

                  <div className="bd-footer">
                    <span className="bd-hint">{showBranding ? 'Powered by BugDrop' : ''}</span>
                    <div className="bd-editor-group">
                      <button
                        type="button"
                        className="bd-btn"
                        onClick={requestClose}
                        disabled={submitting}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="bd-btn bd-btn--primary"
                        disabled={submitting}
                      >
                        {submitting ? (
                          <>
                            <span className="bd-spinner" aria-hidden="true" />
                            Sending…
                          </>
                        ) : (
                          'Send report'
                        )}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </ShadowPortal>
    </>
  );
}
