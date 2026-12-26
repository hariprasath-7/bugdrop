import type {
  BugDropPosition,
  BugDropSubmitResult,
  BugDropTheme,
} from '@bugdrop-js/core';

export interface BugDropVanillaOptions {
  /** Base URL of your BugDrop server (no trailing slash). */
  endpoint: string;
  /** Project key configured on bugdrop-server. */
  projectKey: string;
  /** Floating button position. Defaults to "bottom-left". */
  position?: BugDropPosition;
  /** Color theme. Defaults to "auto". */
  theme?: BugDropTheme;
  /** Custom primary accent color (hex/CSS color). */
  accentColor?: string;
  /** Floating button text. Defaults to "Report issue". */
  buttonLabel?: string;
  /** Modal heading. Defaults to "Report an issue". */
  dialogTitle?: string;
  /** Modal subheading. Defaults to "Help us improve by sharing what happened." */
  dialogSubtitle?: string;
  /** Success screen heading. */
  successTitle?: string;
  /** Success screen message. */
  successMessage?: string;
  /** Show copyable random ref pill on success. Defaults to false. */
  showReference?: boolean;
  /** Show Severity chips. Defaults to false. */
  showSeverity?: boolean;
  /** Show "Powered by BugDrop" footer line. Defaults to true. */
  showBranding?: boolean;
  /** Open the modal immediately on mount. Defaults to false. */
  defaultOpen?: boolean;
  /** Enable Alt+Shift+B keyboard shortcut. Defaults to true. */
  keyboardShortcut?: boolean;
  /** Capture recent console.error and unhandled rejections. Defaults to true. */
  captureConsoleErrors?: boolean;
  /** Allow dragging the trigger pill (saved in localStorage). Defaults to true. */
  draggable?: boolean;
  /** Allow tucking the trigger pill into an edge tab. Defaults to true. */
  collapsible?: boolean;
  /** Prefilled reporter name/email. */
  defaultReporter?: { name?: string; email?: string };
  /** Extra non-sensitive key/value metadata. */
  metadata?: Record<string, string | number | boolean | null>;
  /** Optional Cloudflare Turnstile token resolver. */
  getTurnstileToken?: () => Promise<string | undefined>;
  /** Hide the built-in floating trigger (use instance.open() from your own button). */
  hideTrigger?: boolean;
  /** Fired after a report succeeds. */
  onSuccess?: (result: BugDropSubmitResult) => void;
  /** Fired when submission fails. */
  onError?: (error: Error) => void;
}

export interface BugDropInstance {
  open: () => void;
  close: () => void;
  destroy: () => void;
}
