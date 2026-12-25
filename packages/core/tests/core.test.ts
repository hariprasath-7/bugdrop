import { describe, expect, it, vi } from 'vitest';
import {
  BugDropApiError,
  BugDropClient,
  collectEnvironmentInfo,
  ConsoleErrorBuffer,
  normalizeRect,
} from '../src/index';

describe('ConsoleErrorBuffer', () => {
  it('captures console.error and caps entries at maxEntries', () => {
    const buffer = new ConsoleErrorBuffer(2);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const uninstall = buffer.install();

    try {
      console.error('first error');
      console.error('second error');
      console.error('third error');
      const entries = buffer.getEntries();
      expect(entries).toHaveLength(2);
      expect(entries[0]?.message).toBe('second error');
      expect(entries[1]?.message).toBe('third error');
    } finally {
      uninstall();
      spy.mockRestore();
    }
  });
});

describe('collectEnvironmentInfo', () => {
  it('returns viewport, userAgent, url, and ISO timestamp', () => {
    const env = collectEnvironmentInfo();
    expect(env.url).toBeTruthy();
    expect(env.userAgent).toBeTruthy();
    expect(env.viewport.width).toBeGreaterThanOrEqual(0);
    expect(Number.isNaN(Date.parse(env.timestamp))).toBe(false);
  });
});

describe('normalizeRect', () => {
  it('normalizes dragged coordinates from any direction', () => {
    expect(normalizeRect({ x: 100, y: 80 }, { x: 20, y: 10 })).toEqual({
      x: 20,
      y: 10,
      width: 80,
      height: 70,
    });
  });
});

describe('BugDropClient', () => {
  it('sends multipart report and returns response', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toBe('https://api.bugdrop.test/v1/reports');
      expect(init?.method).toBe('POST');
      expect(init?.body).toBeInstanceOf(FormData);
      const fd = init?.body as FormData;
      const payload = JSON.parse(String(fd.get('payload')));
      expect(payload.projectKey).toBe('my-app');
      expect(payload.title).toBe('Broken modal');
      return new Response(JSON.stringify({ id: 'bd-1', status: 'created', issueNumber: 7 }), {
        status: 201,
      });
    });

    const client = new BugDropClient({
      endpoint: 'https://api.bugdrop.test/',
      projectKey: 'my-app',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const res = await client.submitReport({
      title: 'Broken modal',
      description: 'Close button does not respond.',
      category: 'bug',
      severity: 'high',
      environment: collectEnvironmentInfo(),
      consoleErrors: [],
      screenshots: [
        {
          filename: 'shot.png',
          mimeType: 'image/png',
          dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
          blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }),
        },
      ],
    });

    expect(res).toEqual({ id: 'bd-1', status: 'created', issueNumber: 7 });
  });

  it('throws BugDropApiError on non-OK response', async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ error: 'Rate limited' }), { status: 429 }),
    );
    const client = new BugDropClient({
      endpoint: 'https://api.bugdrop.test',
      projectKey: 'my-app',
      transport: 'json',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await expect(
      client.submitReport({
        title: 'Test',
        description: 'Testing error handling.',
        category: 'other',
        severity: 'low',
        environment: collectEnvironmentInfo(),
        consoleErrors: [],
      }),
    ).rejects.toBeInstanceOf(BugDropApiError);
  });

  it('never invokes fetch bound to the BugDropClient instance', async () => {
    let receivedThis: unknown = 'unset';
    const fakeFetch = function (this: unknown) {
      receivedThis = this;
      return Promise.resolve(
        new Response(JSON.stringify({ id: 'bd-2', status: 'created', issueNumber: 8 }), {
          status: 201,
        }),
      );
    };

    const client = new BugDropClient({
      endpoint: 'https://api.bugdrop.test',
      projectKey: 'my-app',
      transport: 'json',
      fetchImpl: fakeFetch as unknown as typeof fetch,
    });

    await client.submitReport({
      title: 'This binding test',
      description: 'Ensures native window.fetch will not throw Illegal invocation.',
      category: 'bug',
      severity: 'medium',
      environment: collectEnvironmentInfo(),
      consoleErrors: [],
    });

    expect(receivedThis).not.toBe(client);
  });
});
