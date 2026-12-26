'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  BUGDROP_CONSTANTS,
  BugDropClient,
  captureDomScreenshot,
  captureScreenScreenshot,
  collectEnvironmentInfo,
  ConsoleErrorBuffer,
  cropScreenshot,
  fileToScreenshot,
  type BugCategory,
  type BugDropPosition,
  type BugDropSubmitResult,
  type BugDropTheme,
  type ConsoleErrorEntry,
  type EnvironmentInfo,
  type ScreenshotItem,
} from '@bugdrop-js/core';
import { AnnotationEditor } from './AnnotationEditor';
import { AreaSelector } from './AreaSelector';
import { ShadowPortal } from './ShadowPortal';

export interface BugDropProps {
  /** Base URL of your BugDrop server (e.g. "http://localhost:8787"). */
  endpoint: string;
  /** Project key configured in bugdrop-server's bugdrop.config.json. */
  projectKey: string;
  /** Floating button position. Defaults to "bottom-left". */
  position?: BugDropPosition;
  /** Color theme. Defaults to "auto" (follows system preference). */
  theme?: BugDropTheme;
  /** Custom primary accent color (hex/CSS color). */
  accentColor?: string;
  /** Label shown on the default floating button. */
  buttonLabel?: string;
  /** Start with the dialog open. */
  defaultOpen?: boolean;
  /** Enable Alt+Shift+B keyboard shortcut. Defaults to true. */
  keyboardShortcut?: boolean;
  /** Opt-in capture of console.error and unhandledrejection entries. Defaults to true. */
  captureConsoleErrors?: boolean;
  /** Prefilled reporter name/email if your app already knows the signed-in user. */
  defaultReporter?: { name?: string; email?: string };
  /** Extra non-sensitive key/value metadata attached to every report. */
  metadata?: Record<string, string | number | boolean | null>;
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
  { value: 'bug', label: 'Bug / Broken Feature' },
  { value: 'ui', label: 'UI / Visual Issue' },
  { value: 'performance', label: 'Performance' },
  { value: 'feature', label: 'Feature Request' },
  { value: 'other', label: 'Other' },
];

const SEVERITIES: Array<{ value: 'low' | 'medium' | 'high' | 'critical'; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

export function BugDrop({
  endpoint,
  projectKey,
  position = 'bottom-left',
  theme = 'auto',
  accentColor,
  buttonLabel = 'Report issue',
  defaultOpen = false,
  keyboardShortcut = true,
  captureConsoleErrors = true,
  defaultReporter,
  metadata,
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [selectingArea, setSelectingArea] = useState(false);
  const [editingShotId, setEditingShotId] = useState<string | null>(null);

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
  const [showDetails, setShowDetails] = useState(false);

  const [capturing, setCapturing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<BugDropSubmitResult | null>(null);

  useEffect(() => {
    if (!captureConsoleErrors) return;
    const buffer = new ConsoleErrorBuffer(BUGDROP_CONSTANTS.MAX_CONSOLE_ERRORS);
    consoleBufferRef.current = buffer;
    const uninstall = buffer.install();
    return () => {
      uninstall();
      consoleBufferRef.current = null;
    };
  }, [captureConsoleErrors]);

  const openWidget = useCallback(() => {
    setEnvInfo(collectEnvironmentInfo());
    setConsoleErrors(captureConsoleErrors ? consoleBufferRef.current?.getEntries() ?? [] : []);
    setError(null);
    setSubmitResult(null);
    setIsOpen(true);
  }, [captureConsoleErrors]);

  const closeWidget = useCallback(() => {
    setIsOpen(false);
    setSelectingArea(false);
    setEditingShotId(null);
  }, []);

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
    setError(null);
    setSubmitResult(null);
  }, [defaultReporter?.email, defaultReporter?.name]);

  useEffect(() => {
    if (!keyboardShortcut || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        if (isOpen) {
          closeWidget();
        } else {
          openWidget();
        }
      } else if (e.key === 'Escape') {
        if (selectingArea) {
          setSelectingArea(false);
        } else if (editingShotId) {
          setEditingShotId(null);
        } else if (isOpen) {
          closeWidget();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeWidget, editingShotId, isOpen, keyboardShortcut, openWidget, selectingArea]);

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
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const shot = await captureDomScreenshot();
      addScreenshot(shot, true);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Page capture failed (${err.message}). Try "Screen Capture" or upload an image.`
          : 'Page capture failed. Try "Screen Capture" or upload an image.',
      );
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
    } catch (err) {
      setError(
        err instanceof Error
          ? `Area capture failed (${err.message}). Try "Screen Capture" or upload an image.`
          : 'Area capture failed. Try "Screen Capture" or upload an image.',
      );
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
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Screen capture was cancelled.';
      setError(msg);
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
        setError(err instanceof Error ? err.message : 'Could not load image file.');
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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      setError('Please enter a short issue title (at least 3 characters).');
      return;
    }
    if (description.trim().length < 5) {
      setError('Please describe the issue (at least 5 characters).');
      return;
    }

    setSubmitting(true);
    setError(null);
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
        screenshots,
        honeypot: honeypot || undefined,
        turnstileToken,
        metadata,
      });

      setSubmitResult(result);
      onSuccess?.(result);
    } catch (err) {
      const errorObj = err instanceof Error ? err : new Error('Failed to submit bug report.');
      setError(errorObj.message);
      onError?.(errorObj);
    } finally {
      setSubmitting(false);
    }
  };

  const editingShot = editingShotId
    ? screenshots.find((s) => s.id === editingShotId) ?? null
    : null;

  return (
    <>
      {renderTrigger && renderTrigger({ open: openWidget, isOpen })}

      <ShadowPortal theme={theme} accentColor={accentColor}>
        {!renderTrigger && !isOpen && !selectingArea && (
          <button
            type="button"
            className="bd-trigger"
            data-position={position}
            onClick={openWidget}
            aria-label={buttonLabel}
            title={`${buttonLabel}${keyboardShortcut ? ' (Alt+Shift+B)' : ''}`}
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
            <span>{buttonLabel}</span>
          </button>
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
            aria-label="Report an issue"
            onPaste={handlePaste}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) closeWidget();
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
                    <h2 className="bd-heading">Report an Issue</h2>
                    <p className="bd-subheading">Sent directly to the project&apos;s issue tracker</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="bd-icon-btn"
                  onClick={closeWidget}
                  aria-label="Close bug reporter"
                >
                  ✕
                </button>
              </div>

              {submitResult ? (
                <div className="bd-body">
                  <div className="bd-success">
                    <div className="bd-success-icon" aria-hidden="true">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </div>
                    <h3 className="bd-heading">Thanks! Report submitted</h3>
                    <p className="bd-subheading">
                      Reference <strong>{submitResult.id}</strong>
                      {submitResult.issueNumber !== undefined
                        ? ` (Issue #${submitResult.issueNumber})`
                        : ''}
                    </p>
                    {submitResult.issueUrl && (
                      <a
                        href={submitResult.issueUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="bd-btn bd-btn--sm"
                        style={{ textDecoration: 'none' }}
                      >
                        View GitHub Issue
                      </a>
                    )}
                    <div className="bd-editor-group" style={{ marginTop: 8 }}>
                      <button type="button" className="bd-btn" onClick={resetForm}>
                        Report another
                      </button>
                      <button type="button" className="bd-btn bd-btn--primary" onClick={closeWidget}>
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
                        Title
                      </label>
                      <input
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
                        Description
                      </label>
                      <textarea
                        id="bd-description"
                        required
                        minLength={5}
                        maxLength={10000}
                        className="bd-textarea"
                        placeholder="What happened? What did you expect to happen?"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                      />
                    </div>

                    <div className="bd-row">
                      <div className="bd-field">
                        <label className="bd-label" htmlFor="bd-category">
                          Category
                        </label>
                        <select
                          id="bd-category"
                          className="bd-select"
                          value={category}
                          onChange={(e) => setCategory(e.target.value as BugCategory)}
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="bd-field">
                        <label className="bd-label" htmlFor="bd-severity">
                          Severity
                        </label>
                        <select
                          id="bd-severity"
                          className="bd-select"
                          value={severity}
                          onChange={(e) =>
                            setSeverity(e.target.value as 'low' | 'medium' | 'high' | 'critical')
                          }
                        >
                          {SEVERITIES.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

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
                          ({screenshots.length}/{BUGDROP_CONSTANTS.MAX_SCREENSHOTS} · paste or capture)
                        </span>
                      </label>
                      <div className="bd-shot-actions">
                        <button
                          type="button"
                          className="bd-btn bd-btn--sm"
                          disabled={capturing || screenshots.length >= BUGDROP_CONSTANTS.MAX_SCREENSHOTS}
                          onClick={() => void handleCapturePage(false)}
                        >
                          Capture Page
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
                          Screen Capture
                        </button>
                        <button
                          type="button"
                          className="bd-btn bd-btn--sm"
                          disabled={screenshots.length >= BUGDROP_CONSTANTS.MAX_SCREENSHOTS}
                          onClick={() => fileInputRef.current?.click()}
                        >
                          Upload Image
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

                      {screenshots.length > 0 && (
                        <div className="bd-shot-grid">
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

                    <div className="bd-details">
                      <button
                        type="button"
                        className="bd-details-toggle"
                        onClick={() => setShowDetails((prev) => !prev)}
                      >
                        <span>
                          Technical details included
                          {consoleErrors.length > 0 ? ` (${consoleErrors.length} console errors)` : ''}
                        </span>
                        <span>{showDetails ? 'Hide' : 'Preview'}</span>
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
                            },
                            null,
                            2,
                          )}
                        </pre>
                      )}
                    </div>
                  </div>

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
                    <span className="bd-hint">Powered by BugDrop</span>
                    <div className="bd-editor-group">
                      <button
                        type="button"
                        className="bd-btn"
                        onClick={closeWidget}
                        disabled={submitting}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="bd-btn bd-btn--primary"
                        disabled={submitting}
                      >
                        {submitting ? 'Submitting…' : 'Submit Report'}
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
