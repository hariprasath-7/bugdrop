import { BUGDROP_CONSTANTS, type ConsoleErrorEntry, type EnvironmentInfo } from './types';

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
