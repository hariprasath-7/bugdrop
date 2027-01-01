import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDraft, collectEnvironmentInfo, saveDraft } from '@bugdrop-js/core';
import { initBugDrop, type BugDropInstance } from '../src';

function getShadowRoot(): ShadowRoot {
  const host = document.querySelector('[data-bugdrop-root="true"]');
  expect(host).not.toBeNull();
  expect(host?.shadowRoot).not.toBeNull();
  return host!.shadowRoot!;
}

describe('@bugdrop-js/vanilla', () => {
  let instance: BugDropInstance | null = null;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  afterEach(() => {
    instance?.destroy();
    instance = null;
  });

  it('mounts in Shadow DOM, opens on trigger click, and supports category chips', () => {
    instance = initBugDrop({
      endpoint: 'https://bugdrop.example.com',
      projectKey: 'demo-app',
      buttonLabel: 'Send Feedback',
      captureConsoleErrors: false,
    });

    const shadow = getShadowRoot();
    const trigger = shadow.querySelector('.bd-trigger') as HTMLButtonElement | null;
    expect(trigger).not.toBeNull();
    expect(trigger?.textContent).toContain('Send Feedback');

    trigger!.click();
    expect(shadow.querySelector('#bd-dialog-title')?.textContent).toBe('Report an issue');

    const chips = Array.from(shadow.querySelectorAll('.bd-chip')) as HTMLButtonElement[];
    const visualChip = chips.find((c) => c.textContent === 'Visual');
    expect(visualChip).toBeDefined();
    visualChip!.click();

    const updatedChips = Array.from(shadow.querySelectorAll('.bd-chip')) as HTMLButtonElement[];
    const activeVisual = updatedChips.find((c) => c.textContent === 'Visual');
    expect(activeVisual?.getAttribute('aria-checked')).toBe('true');
  });

  it('guards against accidental close when a draft exists', () => {
    instance = initBugDrop({
      endpoint: 'https://bugdrop.example.com',
      projectKey: 'draft-app',
      captureConsoleErrors: false,
    });

    instance.open();
    const shadow = getShadowRoot();

    const titleInput = shadow.querySelector('#bd-title') as HTMLInputElement;
    titleInput.value = 'Login button misaligned';
    titleInput.dispatchEvent(new Event('input', { bubbles: true }));

    const closeBtn = shadow.querySelector('.bd-icon-btn') as HTMLButtonElement;
    closeBtn.click();

    const draftBar = shadow.querySelector('.bd-draft-bar');
    expect(draftBar).not.toBeNull();
    expect(draftBar?.textContent).toContain('Discard this draft?');

    const keepBtn = Array.from(draftBar!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Keep editing'),
    );
    keepBtn?.click();
    expect(shadow.querySelector('.bd-dialog')).not.toBeNull();
    expect(shadow.querySelector('.bd-draft-bar')).toBeNull();

    (shadow.querySelector('.bd-icon-btn') as HTMLButtonElement).click();
    const discardBtn = Array.from(
      shadow.querySelectorAll<HTMLButtonElement>('.bd-draft-bar button'),
    ).find((b) => b.textContent?.includes('Discard'));
    discardBtn?.click();
    expect(shadow.querySelector('.bd-dialog')).toBeNull();
  });

  it('preserves dragged position when tucked to edge tab and expanded', () => {
    window.localStorage.setItem('bugdrop:trigger-pos:pos-app', JSON.stringify({ x: 640, y: 210 }));

    instance = initBugDrop({
      endpoint: 'https://bugdrop.example.com',
      projectKey: 'pos-app',
      captureConsoleErrors: false,
    });

    const shadow = getShadowRoot();
    const wrap = shadow.querySelector('.bd-trigger-wrap') as HTMLDivElement;
    expect(wrap.style.left).toBe('640px');
    expect(wrap.style.top).toBe('210px');

    (shadow.querySelector('.bd-trigger-tuck') as HTMLButtonElement).click();
    const tab = shadow.querySelector('.bd-edge-tab') as HTMLButtonElement;
    expect(tab).not.toBeNull();
    expect(tab.style.top).toBe('210px');

    tab.click();
    const restoredWrap = shadow.querySelector('.bd-trigger-wrap') as HTMLDivElement;
    expect(restoredWrap.style.left).toBe('640px');
    expect(restoredWrap.style.top).toBe('210px');
  });

  it('hides the Ref pill by default on success and removes host on destroy()', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: 'bd-12345678', status: 'created' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    instance = initBugDrop({
      endpoint: 'https://bugdrop.example.com',
      projectKey: 'submit-app',
      captureConsoleErrors: false,
    });

    instance.open();
    const shadow = getShadowRoot();

    const titleInput = shadow.querySelector('#bd-title') as HTMLInputElement;
    titleInput.value = 'Checkout crashes';
    titleInput.dispatchEvent(new Event('input', { bubbles: true }));

    const descInput = shadow.querySelector('#bd-description') as HTMLTextAreaElement;
    descInput.value = 'Clicking Pay throws an unexpected error.';
    descInput.dispatchEvent(new Event('input', { bubbles: true }));

    const form = shadow.querySelector('.bd-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    await vi.waitFor(() => {
      expect(shadow.querySelector('.bd-success')).not.toBeNull();
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(shadow.querySelector('.bd-ref-pill')).toBeNull();
    expect(shadow.querySelector('.bd-success-title')?.textContent).toBe('Thanks for letting us know!');

    instance.destroy();
    instance = null;
    expect(document.querySelector('[data-bugdrop-root="true"]')).toBeNull();
  });

  it('supports hideTrigger option for custom button integration', () => {
    instance = initBugDrop({
      endpoint: 'https://bugdrop.example.com',
      projectKey: 'custom-app',
      hideTrigger: true,
      captureConsoleErrors: false,
    });

    const shadow = getShadowRoot();
    expect(shadow.querySelector('.bd-trigger')).toBeNull();

    instance.open();
    expect(shadow.querySelector('.bd-dialog')).not.toBeNull();
  });

  it('respects enabled: false and excludePaths and supports reportError()', async () => {
    const disabled = initBugDrop({
      endpoint: 'https://bugdrop.example.com',
      projectKey: 'off-app',
      enabled: false,
      captureConsoleErrors: false,
      captureNetworkErrors: false,
      captureBreadcrumbs: false,
    });
    expect(document.querySelector('[data-bugdrop-root="true"]')).toBeNull();
    disabled.destroy();

    history.pushState({}, '', '/login');
    instance = initBugDrop({
      endpoint: 'https://bugdrop.example.com',
      projectKey: 'route-app',
      excludePaths: ['/login', '/auth/*'],
      captureConsoleErrors: false,
      captureNetworkErrors: false,
      captureBreadcrumbs: false,
    });
    const host = document.querySelector('[data-bugdrop-root="true"]') as HTMLElement;
    expect(host.style.display).toBe('none');

    history.pushState({}, '', '/home');
    expect(host.style.display).toBe('');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: 'bd-v-err', status: 'created' }), { status: 201 }),
    );
    const res = await instance.reportError(new Error('Vanilla crash'));
    expect(res).toEqual({ id: 'bd-v-err', status: 'created' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('supports multi-page capture bar, maxScreenshots, and restores persisted drafts', async () => {
    instance = initBugDrop({
      endpoint: 'https://bugdrop.example.com',
      projectKey: 'mp-vanilla-app',
      maxScreenshots: 5,
      captureConsoleErrors: false,
    });

    instance.open();
    const shadow = getShadowRoot();
    expect(shadow.textContent).toContain('(0/5)');

    const titleInput = shadow.querySelector('#bd-title') as HTMLInputElement;
    titleInput.value = 'Cross-page bug';
    titleInput.dispatchEvent(new Event('input', { bubbles: true }));

    const captureMoreBtn = Array.from(shadow.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Capture another page'),
    ) as HTMLButtonElement;
    captureMoreBtn.click();

    expect(shadow.querySelector('.bd-capture-bar')).not.toBeNull();
    expect(shadow.querySelector('.bd-capture-bar')?.textContent).toContain('0/5');
    expect(shadow.querySelector('.bd-dialog')).toBeNull();

    const resumeBtn = Array.from(shadow.querySelectorAll('.bd-capture-bar button')).find((b) =>
      b.textContent?.includes('Back to report'),
    ) as HTMLButtonElement;
    resumeBtn.click();
    expect((shadow.querySelector('#bd-title') as HTMLInputElement).value).toBe('Cross-page bug');

    instance.destroy();
    instance = null;
    await clearDraft('mp-vanilla-app');

    await saveDraft({
      id: 'v-reload-1',
      projectKey: 'mp-vanilla-reload',
      title: 'Saved before reload',
      description: 'Draft persisted',
      category: 'ui',
      severity: 'medium',
      reporterName: '',
      reporterEmail: '',
      minimized: true,
      envInfo: collectEnvironmentInfo(),
      consoleErrors: [],
      networkErrors: [],
      breadcrumbs: [],
      screenshots: [],
      updatedAt: Date.now(),
    });

    instance = initBugDrop({
      endpoint: 'https://bugdrop.example.com',
      projectKey: 'mp-vanilla-reload',
      captureConsoleErrors: false,
    });
    await vi.waitFor(() => {
      const s2 = getShadowRoot();
      expect(s2.querySelector('.bd-capture-bar')).not.toBeNull();
    });

    const discardBtn = getShadowRoot().querySelector('[aria-label="Discard draft"]') as HTMLButtonElement;
    discardBtn.click();
    expect(getShadowRoot().querySelector('.bd-capture-bar')).toBeNull();
    await clearDraft('mp-vanilla-reload');
  });
});
