import { collectEnvironmentInfo } from './diagnostics';
import { buildScreenshotContextMetadata } from './draftStore';
import {
  BUGDROP_CONSTANTS,
  type BugCategory,
  type BugDropClientConfig,
  type BugDropReportPayload,
  type BugDropSubmitResult,
  type BugSeverity,
  type BreadcrumbEntry,
  type ConsoleErrorEntry,
  type NetworkErrorEntry,
  type ReporterInfo,
} from './types';

export class BugDropApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
    public readonly hint?: string,
    public readonly setupUrl?: string,
  ) {
    super(message);
    this.name = 'BugDropApiError';
  }
}

export function extractValidationErrorFields(details: unknown): string[] {
  if (!details || typeof details !== 'object') return [];
  const { fieldErrors } = details as { fieldErrors?: unknown };
  if (!fieldErrors || typeof fieldErrors !== 'object') return [];
  const fields: string[] = [];
  for (const [key, value] of Object.entries(fieldErrors as Record<string, unknown>)) {
    if (Array.isArray(value) && value.length > 0) {
      fields.push(key);
    }
  }
  return fields;
}

export function formatBugDropValidationError(err: BugDropApiError): string {
  const fields = extractValidationErrorFields(err.details);
  if (fields.length === 0) return err.message;
  return `${err.message} (check: ${fields.join(', ')})`;
}

export class BugDropClient {
  private readonly endpoint: string;
  private readonly projectKey: string;
  private readonly transport: 'multipart' | 'json';
  private readonly fetchImpl: typeof fetch;

  constructor(config: BugDropClientConfig) {
    this.endpoint = config.endpoint.replace(/\/+$/, '');
    this.projectKey = config.projectKey;
    this.transport = config.transport ?? 'multipart';
    this.fetchImpl = config.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  }

  async submitReport(
    payload: Omit<BugDropReportPayload, 'projectKey'>,
  ): Promise<BugDropSubmitResult> {
    const url = `${this.endpoint}/v1/reports`;
    const screenshots = payload.screenshots ?? [];
    const metadata = buildScreenshotContextMetadata(screenshots, payload.metadata);
    const fullPayload = {
      projectKey: this.projectKey,
      title: payload.title,
      description: payload.description,
      category: payload.category,
      severity: payload.severity,
      reporter: payload.reporter,
      environment: payload.environment,
      consoleErrors: payload.consoleErrors,
      networkErrors: payload.networkErrors ?? [],
      breadcrumbs: payload.breadcrumbs ?? [],
      honeypot: payload.honeypot,
      turnstileToken: payload.turnstileToken,
      metadata,
    };

    const fetchFn = this.fetchImpl;
    let res: Response;

    if (this.transport === 'multipart' && typeof FormData !== 'undefined') {
      const formData = new FormData();
      formData.set('payload', JSON.stringify(fullPayload));
      for (const shot of screenshots) {
        formData.append('screenshots', shot.blob, shot.filename);
      }
      res = await fetchFn(url, {
        method: 'POST',
        body: formData,
      });
    } else {
      res = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...fullPayload,
          screenshots: screenshots.map((s) => ({
            filename: s.filename,
            mimeType: s.mimeType,
            dataUrl: s.dataUrl,
          })),
        }),
      });
    }

    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      // Leave null if non-JSON response.
    }

    if (!res.ok) {
      const errObj = (data && typeof data === 'object' ? data : {}) as {
        error?: string;
        details?: unknown;
        hint?: string;
        setupUrl?: string;
      };
      throw new BugDropApiError(
        errObj.error || `BugDrop request failed with status ${res.status}`,
        res.status,
        errObj.details,
        errObj.hint,
        errObj.setupUrl,
      );
    }

    return data as BugDropSubmitResult;
  }

  /**
   * Programmatically submit a caught Error (e.g. from an ErrorBoundary or try/catch).
   */
  async reportError(
    error: unknown,
    options?: {
      title?: string;
      description?: string;
      category?: BugCategory;
      severity?: BugSeverity;
      reporter?: ReporterInfo;
      metadata?: Record<string, string | number | boolean | null>;
      consoleErrors?: ConsoleErrorEntry[];
      networkErrors?: NetworkErrorEntry[];
      breadcrumbs?: BreadcrumbEntry[];
      turnstileToken?: string;
    },
  ): Promise<BugDropSubmitResult> {
    const err = error instanceof Error ? error : new Error(String(error));
    const title = (options?.title ?? `${err.name || 'Error'}: ${err.message || 'Unexpected error'}`).slice(0, 200);
    const descParts = [
      options?.description ?? 'Captured automatically via reportError().',
      '',
      `Error: ${err.name}: ${err.message}`,
      ...(err.stack ? ['', 'Stack trace:', err.stack.slice(0, BUGDROP_CONSTANTS.MAX_ERROR_STACK_LENGTH)] : []),
    ];
    return this.submitReport({
      title: title.length >= 3 ? title : `Error: ${title}`,
      description: descParts.join('\n').slice(0, 10_000),
      category: options?.category ?? 'bug',
      severity: options?.severity ?? 'high',
      reporter: options?.reporter,
      environment: collectEnvironmentInfo(),
      consoleErrors: options?.consoleErrors ?? [
        {
          level: 'error',
          message: err.message.slice(0, BUGDROP_CONSTANTS.MAX_ERROR_MESSAGE_LENGTH),
          stack: err.stack?.slice(0, BUGDROP_CONSTANTS.MAX_ERROR_STACK_LENGTH),
          timestamp: new Date().toISOString(),
        },
      ],
      networkErrors: options?.networkErrors ?? [],
      breadcrumbs: options?.breadcrumbs ?? [],
      metadata: options?.metadata,
      turnstileToken: options?.turnstileToken,
    });
  }
}
