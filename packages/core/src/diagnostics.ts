import {
  BUGDROP_CONSTANTS,
  type BreadcrumbEntry,
  type ConsoleErrorEntry,
  type EnvironmentInfo,
  type NetworkErrorEntry,
} from './types';

const SENSITIVE_PARAM_RE =
  /^(token|access_token|id_token|refresh_token|api_key|apikey|key|code|auth|authorization|sig|signature|secret|password|passwd|email)$/i;

/**
 * Redacts common secret/PII query parameters from a URL string and truncates it safely.
 */
export function redactUrl(rawUrl: string, maxLen: number = BUGDROP_CONSTANTS.MAX_URL_LENGTH): string {
  if (!rawUrl) return '';
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
    const isAbsolute = /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(rawUrl);
    const parsed = new URL(rawUrl, base);
    parsed.searchParams.forEach((_val, key) => {
      if (SENSITIVE_PARAM_RE.test(key)) {
        parsed.searchParams.set(key, '[redacted]');
      }
    });
    const out = isAbsolute
      ? parsed.toString()
      : `${parsed.pathname}${parsed.search}${parsed.hash}`;
    return truncate(out, maxLen);
  } catch {
    return truncate(rawUrl, maxLen);
  }
}

/**
 * Checks whether a pathname matches any exact path, prefix wildcard (`/auth/*`), or RegExp rule.
 */
export function matchesExcludePath(
  pathname: string,
  excludePaths?: Array<string | RegExp>,
): boolean {
  if (!excludePaths || excludePaths.length === 0) return false;
  const normalized = pathname.replace(/\/+$/, '') || '/';
  for (const rule of excludePaths) {
    if (rule instanceof RegExp) {
      if (rule.test(pathname) || rule.test(normalized)) return true;
      continue;
    }
    const trimmed = rule.trim();
    if (!trimmed) continue;
    if (trimmed.endsWith('/*')) {
      const prefix = trimmed.slice(0, -2).replace(/\/+$/, '') || '/';
      if (normalized === prefix || normalized.startsWith(`${prefix}/`)) return true;
      continue;
    }
    const ruleNorm = trimmed.replace(/\/+$/, '') || '/';
    if (normalized === ruleNorm) return true;
  }
  return false;
}

function truncate(str: string, maxLen: number): string {
  return str.length > maxLen ? `${str.slice(0, maxLen)}…` : str;
}

function formatArg(arg: unknown): string {
  if (arg instanceof Error) {
    return arg.message || arg.name;
  }
  if (typeof arg === 'string') return arg;
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

export function collectEnvironmentInfo(): EnvironmentInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      url: 'http://localhost',
      userAgent: 'server',
      viewport: { width: 0, height: 0 },
      timestamp: new Date().toISOString(),
    };
  }

  let timezone: string | undefined;
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timezone = undefined;
  }

  return {
    url: window.location.href,
    pathname: window.location.pathname,
    referrer: document.referrer || undefined,
    userAgent: navigator.userAgent,
    language: navigator.language || undefined,
    platform: navigator.platform || undefined,
    viewport: {
      width: window.innerWidth,
      height: window.innerHeight,
    },
    screen: window.screen
      ? {
          width: window.screen.width,
          height: window.screen.height,
          pixelRatio: window.devicePixelRatio || 1,
        }
      : undefined,
    timezone,
    timestamp: new Date().toISOString(),
  };
}

export class ConsoleErrorBuffer {
  private entries: ConsoleErrorEntry[] = [];
  private originalConsoleError: typeof console.error | null = null;
  private installed = false;
  private readonly maxEntries: number;

  private readonly onWindowError = (event: ErrorEvent) => {
    const err = event.error instanceof Error ? event.error : undefined;
    this.push({
      level: 'error',
      message: truncate(
        event.message || err?.message || 'Uncaught error',
        BUGDROP_CONSTANTS.MAX_ERROR_MESSAGE_LENGTH,
      ),
      stack: err?.stack ? truncate(err.stack, BUGDROP_CONSTANTS.MAX_ERROR_STACK_LENGTH) : undefined,
      timestamp: new Date().toISOString(),
    });
  };

  private readonly onUnhandledRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const err = reason instanceof Error ? reason : undefined;
    this.push({
      level: 'unhandledrejection',
      message: truncate(
        err?.message || formatArg(reason) || 'Unhandled promise rejection',
        BUGDROP_CONSTANTS.MAX_ERROR_MESSAGE_LENGTH,
      ),
      stack: err?.stack ? truncate(err.stack, BUGDROP_CONSTANTS.MAX_ERROR_STACK_LENGTH) : undefined,
      timestamp: new Date().toISOString(),
    });
  };

  constructor(maxEntries: number = BUGDROP_CONSTANTS.MAX_CONSOLE_ERRORS) {
    this.maxEntries = maxEntries;
  }

  install(): () => void {
    if (this.installed || typeof window === 'undefined') {
      return () => {};
    }
    this.installed = true;

    this.originalConsoleError = console.error.bind(console);
    console.error = (...args: unknown[]) => {
      const firstErr = args.find((a): a is Error => a instanceof Error);
      const message = args.map(formatArg).join(' ');
      this.push({
        level: 'error',
        message: truncate(message || 'console.error', BUGDROP_CONSTANTS.MAX_ERROR_MESSAGE_LENGTH),
        stack: firstErr?.stack
          ? truncate(firstErr.stack, BUGDROP_CONSTANTS.MAX_ERROR_STACK_LENGTH)
          : undefined,
        timestamp: new Date().toISOString(),
      });
      this.originalConsoleError?.(...args);
    };

    window.addEventListener('error', this.onWindowError);
    window.addEventListener('unhandledrejection', this.onUnhandledRejection);

    return () => this.uninstall();
  }

  uninstall(): void {
    if (!this.installed || typeof window === 'undefined') return;
    this.installed = false;
    if (this.originalConsoleError) {
      console.error = this.originalConsoleError;
      this.originalConsoleError = null;
    }
    window.removeEventListener('error', this.onWindowError);
    window.removeEventListener('unhandledrejection', this.onUnhandledRejection);
  }

  push(entry: ConsoleErrorEntry): void {
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries = this.entries.slice(this.entries.length - this.maxEntries);
    }
  }

  getEntries(): ConsoleErrorEntry[] {
    return [...this.entries];
  }

  clear(): void {
    this.entries = [];
  }
}

export interface NetworkErrorBufferOptions {
  maxEntries?: number;
  /** Requests targeting this URL prefix (e.g. your bugdrop-server endpoint) are ignored. */
  ignoreUrlPrefix?: string;
}

/**
 * Captures metadata for failed fetch/XHR requests (HTTP >= 400 or network error).
 * Never inspects request/response bodies or headers, and redacts sensitive query parameters.
 */
export class NetworkErrorBuffer {
  private entries: NetworkErrorEntry[] = [];
  private originalFetch: typeof window.fetch | null = null;
  private originalXhrOpen: typeof XMLHttpRequest.prototype.open | null = null;
  private originalXhrSend: typeof XMLHttpRequest.prototype.send | null = null;
  private installed = false;
  private readonly maxEntries: number;
  private readonly ignorePrefix: string;

  constructor(options: NetworkErrorBufferOptions = {}) {
    this.maxEntries = options.maxEntries ?? BUGDROP_CONSTANTS.MAX_NETWORK_ERRORS;
    this.ignorePrefix = (options.ignoreUrlPrefix ?? '').replace(/\/+$/, '').toLowerCase();
  }

  private shouldIgnore(rawUrl: string): boolean {
    if (!this.ignorePrefix || !rawUrl) return false;
    return rawUrl.toLowerCase().startsWith(this.ignorePrefix);
  }

  install(): () => void {
    if (this.installed || typeof window === 'undefined') {
      return () => {};
    }
    this.installed = true;
    const self = this;

    if (typeof window.fetch === 'function') {
      const origFetch = window.fetch;
      this.originalFetch = origFetch;
      window.fetch = function bugdropPatchedFetch(
        input: RequestInfo | URL,
        init?: RequestInit,
      ): Promise<Response> {
        const rawUrl =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input?.url ?? '';
        const method = (
          init?.method ??
          (typeof input === 'object' && input && 'method' in input ? input.method : undefined) ??
          'GET'
        ).toUpperCase();

        if (self.shouldIgnore(rawUrl)) {
          return origFetch.call(this, input, init);
        }

        const startedAt = Date.now();
        return origFetch.call(this, input, init).then(
          (res) => {
            if (!res.ok && res.status >= 400) {
              self.push({
                method,
                url: redactUrl(rawUrl),
                status: res.status,
                statusText: res.statusText ? truncate(res.statusText, 80) : undefined,
                durationMs: Math.max(0, Date.now() - startedAt),
                source: 'fetch',
                timestamp: new Date().toISOString(),
              });
            }
            return res;
          },
          (err: unknown) => {
            self.push({
              method,
              url: redactUrl(rawUrl),
              status: 0,
              statusText: err instanceof Error ? truncate(err.message, 80) : 'Network error',
              durationMs: Math.max(0, Date.now() - startedAt),
              source: 'fetch',
              timestamp: new Date().toISOString(),
            });
            throw err;
          },
        );
      };
    }

    if (typeof XMLHttpRequest !== 'undefined') {
      const metaMap = new WeakMap<XMLHttpRequest, { method: string; url: string; startedAt: number }>();
      const origOpen = XMLHttpRequest.prototype.open;
      const origSend = XMLHttpRequest.prototype.send;
      this.originalXhrOpen = origOpen;
      this.originalXhrSend = origSend;

      XMLHttpRequest.prototype.open = function bugdropPatchedXhrOpen(
        this: XMLHttpRequest,
        method: string,
        url: string | URL,
        ...rest: unknown[]
      ) {
        metaMap.set(this, {
          method: (method || 'GET').toUpperCase(),
          url: String(url ?? ''),
          startedAt: Date.now(),
        });
        return origOpen.apply(this, [method, url, ...rest] as Parameters<typeof origOpen>);
      };

      XMLHttpRequest.prototype.send = function bugdropPatchedXhrSend(
        this: XMLHttpRequest,
        body?: Document | XMLHttpRequestBodyInit | null,
      ) {
        const meta = metaMap.get(this);
        if (meta && !self.shouldIgnore(meta.url)) {
          meta.startedAt = Date.now();
          this.addEventListener(
            'loadend',
            () => {
              if (this.status === 0 || this.status >= 400) {
                self.push({
                  method: meta.method,
                  url: redactUrl(meta.url),
                  status: this.status,
                  statusText: this.statusText ? truncate(this.statusText, 80) : undefined,
                  durationMs: Math.max(0, Date.now() - meta.startedAt),
                  source: 'xhr',
                  timestamp: new Date().toISOString(),
                });
              }
            },
            { once: true },
          );
        }
        return origSend.call(this, body);
      };
    }

    return () => this.uninstall();
  }

  uninstall(): void {
    if (!this.installed || typeof window === 'undefined') return;
    this.installed = false;
    if (this.originalFetch) {
      window.fetch = this.originalFetch;
      this.originalFetch = null;
    }
    if (this.originalXhrOpen && typeof XMLHttpRequest !== 'undefined') {
      XMLHttpRequest.prototype.open = this.originalXhrOpen;
      this.originalXhrOpen = null;
    }
    if (this.originalXhrSend && typeof XMLHttpRequest !== 'undefined') {
      XMLHttpRequest.prototype.send = this.originalXhrSend;
      this.originalXhrSend = null;
    }
  }

  push(entry: NetworkErrorEntry): void {
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries = this.entries.slice(this.entries.length - this.maxEntries);
    }
  }

  getEntries(): NetworkErrorEntry[] {
    return [...this.entries];
  }

  clear(): void {
    this.entries = [];
  }
}

function describeClickTarget(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  if (target.closest('[data-bugdrop-ignore="true"]')) return null;

  const interactive = target.closest('button, a, [role="button"], [data-testid]') ?? target;
  const tag = interactive.tagName.toLowerCase();

  // Never read values or text from form inputs/textareas/selects.
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    const inputType = interactive.getAttribute('type') || '';
    const testId = interactive.getAttribute('data-testid');
    const aria = interactive.getAttribute('aria-label');
    const hint = testId ? `[data-testid="${testId}"]` : aria ? `"${aria}"` : inputType ? `[type="${inputType}"]` : '';
    return truncate(`${tag}${hint ? ` ${hint}` : ''}`, BUGDROP_CONSTANTS.MAX_BREADCRUMB_LENGTH);
  }

  const testId = interactive.getAttribute('data-testid');
  const aria = interactive.getAttribute('aria-label');
  if (aria) {
    return truncate(`${tag} "${aria.trim().slice(0, 48)}"`, BUGDROP_CONSTANTS.MAX_BREADCRUMB_LENGTH);
  }
  if (testId) {
    return truncate(`${tag} [data-testid="${testId}"]`, BUGDROP_CONSTANTS.MAX_BREADCRUMB_LENGTH);
  }
  const text = (interactive.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (text && (tag === 'button' || tag === 'a' || interactive.getAttribute('role') === 'button')) {
    return truncate(`${tag} "${text.slice(0, 48)}"`, BUGDROP_CONSTANTS.MAX_BREADCRUMB_LENGTH);
  }
  return null;
}

/**
 * Tracks a ring buffer of recent route navigations and safe interactive clicks.
 * Skips clicks inside BugDrop itself and never captures form input values.
 */
export class BreadcrumbBuffer {
  private entries: BreadcrumbEntry[] = [];
  private installed = false;
  private lastRoute = '';
  private originalPushState: typeof history.pushState | null = null;
  private originalReplaceState: typeof history.replaceState | null = null;
  private readonly maxEntries: number;

  private readonly recordNavigation = () => {
    if (typeof window === 'undefined') return;
    const next = `${window.location.pathname}${window.location.hash}`;
    if (next === this.lastRoute) return;
    const message = this.lastRoute ? `${this.lastRoute} -> ${next}` : next;
    this.lastRoute = next;
    this.push({
      type: 'navigation',
      message: truncate(message, BUGDROP_CONSTANTS.MAX_BREADCRUMB_LENGTH),
      timestamp: new Date().toISOString(),
    });
  };

  private readonly onClick = (e: MouseEvent) => {
    const desc = describeClickTarget(e.target);
    if (!desc) return;
    this.push({
      type: 'click',
      message: desc,
      timestamp: new Date().toISOString(),
    });
  };

  constructor(maxEntries: number = BUGDROP_CONSTANTS.MAX_BREADCRUMBS) {
    this.maxEntries = maxEntries;
  }

  install(): () => void {
    if (this.installed || typeof window === 'undefined') {
      return () => {};
    }
    this.installed = true;
    this.lastRoute = `${window.location.pathname}${window.location.hash}`;
    const self = this;

    if (typeof history !== 'undefined') {
      const origPush = history.pushState;
      const origReplace = history.replaceState;
      this.originalPushState = origPush;
      this.originalReplaceState = origReplace;

      history.pushState = function bugdropPushState(...args) {
        const result = origPush.apply(this, args);
        self.recordNavigation();
        return result;
      };
      history.replaceState = function bugdropReplaceState(...args) {
        const result = origReplace.apply(this, args);
        self.recordNavigation();
        return result;
      };
    }

    window.addEventListener('popstate', this.recordNavigation);
    window.addEventListener('hashchange', this.recordNavigation);
    document.addEventListener('click', this.onClick, { capture: true, passive: true });

    return () => this.uninstall();
  }

  uninstall(): void {
    if (!this.installed || typeof window === 'undefined') return;
    this.installed = false;
    if (this.originalPushState && typeof history !== 'undefined') {
      history.pushState = this.originalPushState;
      this.originalPushState = null;
    }
    if (this.originalReplaceState && typeof history !== 'undefined') {
      history.replaceState = this.originalReplaceState;
      this.originalReplaceState = null;
    }
    window.removeEventListener('popstate', this.recordNavigation);
    window.removeEventListener('hashchange', this.recordNavigation);
    document.removeEventListener('click', this.onClick, { capture: true });
  }

  push(entry: BreadcrumbEntry): void {
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries = this.entries.slice(this.entries.length - this.maxEntries);
    }
  }

  getEntries(): BreadcrumbEntry[] {
    return [...this.entries];
  }

  clear(): void {
    this.entries = [];
  }
}
