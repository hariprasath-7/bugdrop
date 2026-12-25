import type { BugDropClientConfig, BugDropReportPayload, BugDropSubmitResult } from './types';

export class BugDropApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'BugDropApiError';
  }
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
    const fullPayload = {
      projectKey: this.projectKey,
      title: payload.title,
      description: payload.description,
      category: payload.category,
      severity: payload.severity,
      reporter: payload.reporter,
      environment: payload.environment,
      consoleErrors: payload.consoleErrors,
      honeypot: payload.honeypot,
      turnstileToken: payload.turnstileToken,
      metadata: payload.metadata,
    };

    const screenshots = payload.screenshots ?? [];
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
      };
      throw new BugDropApiError(
        errObj.error || `BugDrop request failed with status ${res.status}`,
        res.status,
        errObj.details,
      );
    }

    return data as BugDropSubmitResult;
  }
}
