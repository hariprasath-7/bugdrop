export type BugCategory = 'bug' | 'ui' | 'performance' | 'feature' | 'other';
export type BugSeverity = 'low' | 'medium' | 'high' | 'critical';
export type BugDropTheme = 'auto' | 'light' | 'dark';
export type BugDropPosition = 'left' | 'bottom-left' | 'bottom-right' | 'right';

export interface ConsoleErrorEntry {
  level: 'error' | 'unhandledrejection';
  message: string;
  stack?: string;
  timestamp: string;
}

export interface NetworkErrorEntry {
  method: string;
  url: string;
  status: number;
  statusText?: string;
  durationMs?: number;
  source?: 'fetch' | 'xhr';
  timestamp: string;
}

export interface BreadcrumbEntry {
  type: 'navigation' | 'click';
  message: string;
  timestamp: string;
}

export interface EnvironmentInfo {
  url: string;
  pathname?: string;
  referrer?: string;
  userAgent: string;
  language?: string;
  platform?: string;
  viewport: { width: number; height: number };
  screen?: { width: number; height: number; pixelRatio?: number };
  timezone?: string;
  timestamp: string;
}

export interface ReporterInfo {
  name?: string;
  email?: string;
}

export interface ScreenshotItem {
  id: string;
  filename: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
  capturedAt?: string;
  pageUrl?: string;
  pagePath?: string;
  caption?: string;
  stepIndex?: number;
}

export interface ScreenshotContextEntry {
  index: number;
  filename: string;
  capturedAt?: string;
  pagePath?: string;
  pageUrl?: string;
  caption?: string;
  stepIndex?: number;
}

export interface BugDropReportPayload {
  projectKey: string;
  title: string;
  description: string;
  category: BugCategory;
  severity: BugSeverity;
  reporter?: ReporterInfo;
  environment: EnvironmentInfo;
  consoleErrors: ConsoleErrorEntry[];
  networkErrors?: NetworkErrorEntry[];
  breadcrumbs?: BreadcrumbEntry[];
  screenshots?: Array<
    Pick<
      ScreenshotItem,
      | 'filename'
      | 'mimeType'
      | 'dataUrl'
      | 'blob'
      | 'capturedAt'
      | 'pageUrl'
      | 'pagePath'
      | 'caption'
      | 'stepIndex'
    >
  >;
  honeypot?: string;
  turnstileToken?: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface BugDropSubmitResult {
  id: string;
  status: 'created';
  issueNumber?: number;
  issueUrl?: string;
}

export interface BugDropClientConfig {
  endpoint: string;
  /** Project key from the BugDrop Dashboard (https://bugdrop-dashboard.vercel.app) or bugdrop-server. Never invent a placeholder key. */
  projectKey: string;
  transport?: 'multipart' | 'json';
  fetchImpl?: typeof fetch;
}

export const BUGDROP_CONSTANTS = {
  MAX_SCREENSHOTS: 6,
  MAX_IMAGE_WIDTH: 1440,
  MAX_IMAGE_BYTES: 2 * 1024 * 1024, // 2 MB client cap
  MAX_CONSOLE_ERRORS: 30,
  MAX_NETWORK_ERRORS: 20,
  MAX_BREADCRUMBS: 25,
  MAX_ERROR_MESSAGE_LENGTH: 1500,
  MAX_ERROR_STACK_LENGTH: 3000,
  MAX_URL_LENGTH: 512,
  MAX_BREADCRUMB_LENGTH: 160,
  MAX_SCREENSHOT_CAPTION_LENGTH: 120,
  MAX_SCREENSHOT_CONTEXT_METADATA_LENGTH: 3500,
} as const;
