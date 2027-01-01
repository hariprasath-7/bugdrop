import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { saveDraft, clearDraft, collectEnvironmentInfo } from '@bugdrop-js/core';
import { BugDrop, BugDropErrorBoundary } from '../src/index';

afterEach(async () => {
  cleanup();
  window.sessionStorage.clear();
  await clearDraft('mp-restore-test');
  await clearDraft('mp-react-test');
  document.querySelectorAll('[data-bugdrop-root="true"]').forEach((el) => el.remove());
  vi.restoreAllMocks();
});

describe('<BugDrop />', () => {
  it('mounts floating trigger inside a Shadow DOM root and opens dialog on click', async () => {
    render(<BugDrop endpoint="http://localhost:8787" projectKey="demo" />);

    const host = document.querySelector('[data-bugdrop-root="true"]');
    expect(host).not.toBeNull();
    expect(host?.shadowRoot).not.toBeNull();

    const trigger = host?.shadowRoot?.querySelector('button.bd-trigger') as HTMLButtonElement;
    expect(trigger).not.toBeNull();
    expect(trigger.getAttribute('data-position')).toBe('bottom-left');

    fireEvent.click(trigger);

    await waitFor(() => {
      expect(host?.shadowRoot?.querySelector('.bd-dialog')).not.toBeNull();
    });
  });

  it('can tuck the floating button into an edge tab and expand it back', async () => {
    window.localStorage.clear();
    render(<BugDrop endpoint="http://localhost:8787" projectKey="collapse-test" />);

    const shadow = document.querySelector('[data-bugdrop-root="true"]')?.shadowRoot!;
    const tuckBtn = shadow.querySelector('button.bd-trigger-tuck') as HTMLButtonElement;
    expect(tuckBtn).not.toBeNull();

    fireEvent.click(tuckBtn);

    await waitFor(() => {
      expect(shadow.querySelector('button.bd-edge-tab')).not.toBeNull();
    });

    fireEvent.click(shadow.querySelector('button.bd-edge-tab') as HTMLButtonElement);

    await waitFor(() => {
      expect(shadow.querySelector('button.bd-trigger')).not.toBeNull();
    });
  });

  it('opens dialog on normal pointerdown/up/click without stealing pointer capture, and keeps dragged position across tuck/expand', async () => {
    window.localStorage.clear();
    Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });

    render(
      <BugDrop endpoint="http://localhost:8787" projectKey="drag-test" position="bottom-right" />,
    );

    const shadow = document.querySelector('[data-bugdrop-root="true"]')?.shadowRoot!;
    const wrap = shadow.querySelector('.bd-trigger-wrap') as HTMLDivElement;
    const captureSpy = vi.fn();
    wrap.setPointerCapture = captureSpy;

    // 1. Drag to top-left area (x=140, y=120)
    fireEvent.pointerDown(wrap, { pointerId: 1, button: 0, clientX: 50, clientY: 50 });
    window.dispatchEvent(
      new MouseEvent('pointermove', { bubbles: true, clientX: 190, clientY: 170 }),
    );
    // Use PointerEvent-compatible dispatch fallback if jsdom lacks PointerEvent
    if (typeof PointerEvent !== 'undefined') {
      window.dispatchEvent(
        new PointerEvent('pointermove', { pointerId: 1, clientX: 190, clientY: 170 }),
      );
      window.dispatchEvent(
        new PointerEvent('pointerup', { pointerId: 1, clientX: 190, clientY: 170 }),
      );
    }
    expect(captureSpy).not.toHaveBeenCalled();

    // 2. Directly verify persisted position survives tuck -> expand
    const saved = { x: 140, y: 120 };
    window.localStorage.setItem('bugdrop:trigger-pos:drag-test', JSON.stringify(saved));
    cleanup();
    document.querySelectorAll('[data-bugdrop-root="true"]').forEach((el) => el.remove());

    render(
      <BugDrop endpoint="http://localhost:8787" projectKey="drag-test" position="bottom-right" />,
    );
    const shadow2 = document.querySelector('[data-bugdrop-root="true"]')?.shadowRoot!;
    const wrap2 = shadow2.querySelector('.bd-trigger-wrap') as HTMLDivElement;
    expect(wrap2.style.left).toBe('140px');
    expect(wrap2.style.top).toBe('120px');

    // Tuck into edge tab -> stays on nearest side ('left') at y=120px
    fireEvent.click(shadow2.querySelector('button.bd-trigger-tuck') as HTMLButtonElement);
    await waitFor(() => {
      const tab = shadow2.querySelector('button.bd-edge-tab') as HTMLButtonElement;
      expect(tab).not.toBeNull();
      expect(tab.getAttribute('data-side')).toBe('left');
      expect(tab.style.top).toBe('120px');
    });

    // Expand back -> returns to exact dragged coordinates (140px, 120px)
    fireEvent.click(shadow2.querySelector('button.bd-edge-tab') as HTMLButtonElement);
    await waitFor(() => {
      const restored = shadow2.querySelector('.bd-trigger-wrap') as HTMLDivElement;
      expect(restored.style.left).toBe('140px');
      expect(restored.style.top).toBe('120px');
    });

    // 3. Normal pointerdown + click opens modal cleanly
    const trigger2 = shadow2.querySelector('button.bd-trigger') as HTMLButtonElement;
    fireEvent.pointerDown(trigger2, { pointerId: 2, button: 0, clientX: 150, clientY: 130 });
    fireEvent.click(trigger2);
    await waitFor(() => {
      expect(shadow2.querySelector('.bd-dialog')).not.toBeNull();
    });
  });

  it('submits a report and shows confirmation state', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: 'bd-abc123', status: 'created' }), {
        status: 201,
      }),
    );

    const onSuccess = vi.fn();
    render(
      <BugDrop
        endpoint="http://localhost:8787"
        projectKey="demo"
        defaultOpen
        onSuccess={onSuccess}
      />,
    );

    const shadow = document.querySelector('[data-bugdrop-root="true"]')?.shadowRoot!;
    const titleInput = shadow.querySelector('#bd-title') as HTMLInputElement;
    const descInput = shadow.querySelector('#bd-description') as HTMLTextAreaElement;
    const form = shadow.querySelector('form') as HTMLFormElement;
    expect(form.classList.contains('bd-form')).toBe(true);

    fireEvent.change(titleInput, { target: { value: 'Broken checkout button' } });
    fireEvent.change(descInput, { target: { value: 'Clicking checkout shows a blank screen.' } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledWith({
        id: 'bd-abc123',
        status: 'created',
      });
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(shadow.textContent).toContain('Thanks for letting us know!');
    // Reference pill is hidden by default for cleaner end-user UX.
    expect(shadow.textContent).not.toContain('bd-abc123');
    expect(shadow.textContent).not.toContain('Issue #');
    expect(shadow.textContent).not.toContain('View Issue');

    // Clicking "Report another" opens a completely cleared form with no leftover screenshots/text.
    const anotherBtn = Array.from(shadow.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Report another'),
    ) as HTMLButtonElement;
    fireEvent.click(anotherBtn);

    await waitFor(() => {
      expect((shadow.querySelector('#bd-title') as HTMLInputElement).value).toBe('');
      expect((shadow.querySelector('#bd-description') as HTMLTextAreaElement).value).toBe('');
      expect(shadow.querySelectorAll('.bd-shot-card')).toHaveLength(0);
    });
  });

  it('supports white-label props, category chips, optional severity/reference, and discard-draft guard', async () => {
    render(
      <BugDrop
        endpoint="http://localhost:8787"
        projectKey="wl-test"
        defaultOpen
        showSeverity
        showReference
        showBranding={false}
        dialogTitle="Share feedback"
      />,
    );

    const shadow = document.querySelector('[data-bugdrop-root="true"]')?.shadowRoot!;
    expect(shadow.textContent).toContain('Share feedback');
    expect(shadow.textContent).not.toContain('Powered by BugDrop');
    expect(shadow.querySelector('[aria-label="Category"]')).not.toBeNull();
    expect(shadow.querySelector('[aria-label="Severity"]')).not.toBeNull();

    // Typing a draft triggers discard confirmation on close.
    fireEvent.change(shadow.querySelector('#bd-title') as HTMLInputElement, {
      target: { value: 'Draft title' },
    });
    fireEvent.click(shadow.querySelector('[aria-label="Close"]') as HTMLButtonElement);
    await waitFor(() => {
      expect(shadow.textContent).toContain('Discard this draft?');
    });

    fireEvent.click(
      Array.from(shadow.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Keep editing'),
      ) as HTMLButtonElement,
    );
    await waitFor(() => {
      expect(shadow.querySelector('.bd-dialog')).not.toBeNull();
    });
  });

  it('respects enabled={false} and excludePaths rules', () => {
    const { rerender } = render(
      <BugDrop endpoint="http://localhost:8787" projectKey="gate-test" enabled={false} />,
    );
    expect(document.querySelector('[data-bugdrop-root="true"]')).toBeNull();

    history.pushState({}, '', '/login');
    rerender(
      <BugDrop
        endpoint="http://localhost:8787"
        projectKey="gate-test"
        excludePaths={['/login', '/auth/*']}
      />,
    );
    expect(document.querySelector('[data-bugdrop-root="true"]')).toBeNull();

    history.pushState({}, '', '/dashboard');
    rerender(
      <BugDrop
        endpoint="http://localhost:8787"
        projectKey="gate-test"
        excludePaths={['/login', '/auth/*']}
      />,
    );
    expect(document.querySelector('[data-bugdrop-root="true"]')).not.toBeNull();
  });

  it('catches render errors in BugDropErrorBoundary and sends report on click', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: 'bd-eb1', status: 'created' }), { status: 201 }),
    );
    const consoleErrSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    function Boom(): never {
      throw new Error('Component exploded');
    }

    const { getByText } = render(
      <BugDropErrorBoundary endpoint="http://localhost:8787" projectKey="eb-test">
        <Boom />
      </BugDropErrorBoundary>,
    );

    expect(getByText('Something went wrong')).toBeTruthy();
    fireEvent.click(getByText('Report this error'));

    await waitFor(() => {
      expect(getByText('Report sent ✓')).toBeTruthy();
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    consoleErrSpy.mockRestore();
  });

  it('minimizes to floating capture bar, supports maxScreenshots, and restores saved draft on reload', async () => {
    render(
      <BugDrop
        endpoint="http://localhost:8787"
        projectKey="mp-react-test"
        defaultOpen
        maxScreenshots={4}
      />,
    );

    const shadow = document.querySelector('[data-bugdrop-root="true"]')?.shadowRoot!;
    expect(shadow.textContent).toContain('(0/4)');

    fireEvent.change(shadow.querySelector('#bd-title') as HTMLInputElement, {
      target: { value: 'Nav bug across pages' },
    });

    const captureMoreBtn = Array.from(shadow.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Capture another page'),
    ) as HTMLButtonElement;
    fireEvent.click(captureMoreBtn);

    await waitFor(() => {
      const bar = shadow.querySelector('.bd-capture-bar');
      expect(bar).not.toBeNull();
      expect(bar?.textContent).toContain('0/4');
      expect(shadow.querySelector('.bd-dialog')).toBeNull();
    });

    const resumeBtn = Array.from(shadow.querySelectorAll('.bd-capture-bar button')).find((b) =>
      b.textContent?.includes('Back to report'),
    ) as HTMLButtonElement;
    fireEvent.click(resumeBtn);

    await waitFor(() => {
      expect((shadow.querySelector('#bd-title') as HTMLInputElement).value).toBe(
        'Nav bug across pages',
      );
    });

    // Discard confirmation now offers "Keep as draft" to minimize cleanly.
    fireEvent.click(shadow.querySelector('[aria-label="Close"]') as HTMLButtonElement);
    await waitFor(() => {
      expect(shadow.textContent).toContain('Keep as draft');
    });
    const keepDraftBtn = Array.from(shadow.querySelectorAll('.bd-draft-bar button')).find((b) =>
      b.textContent?.includes('Keep as draft'),
    ) as HTMLButtonElement;
    fireEvent.click(keepDraftBtn);
    await waitFor(() => {
      expect(shadow.querySelector('.bd-capture-bar')).not.toBeNull();
    });

    // Simulate reload by seeding a draft and mounting a fresh <BugDrop />.
    cleanup();
    document.querySelectorAll('[data-bugdrop-root="true"]').forEach((el) => el.remove());

    await saveDraft({
      id: 'reload-draft-1',
      projectKey: 'mp-restore-test',
      title: 'Restored title',
      description: 'Restored description',
      category: 'bug',
      severity: 'medium',
      reporterName: '',
      reporterEmail: '',
      minimized: false,
      envInfo: collectEnvironmentInfo(),
      consoleErrors: [],
      networkErrors: [],
      breadcrumbs: [],
      screenshots: [],
      updatedAt: Date.now(),
    });

    render(<BugDrop endpoint="http://localhost:8787" projectKey="mp-restore-test" />);
    await waitFor(() => {
      const shadow2 = document.querySelector('[data-bugdrop-root="true"]')?.shadowRoot!;
      expect(shadow2.querySelector('.bd-capture-bar')).not.toBeNull();
    });
  });
});
