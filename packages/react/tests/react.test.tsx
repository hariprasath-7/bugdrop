import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { BugDrop } from '../src/index';

afterEach(() => {
  cleanup();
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
    expect(shadow.textContent).toContain('Report received — thank you!');
    expect(shadow.textContent).toContain('bd-abc123');
    expect(shadow.textContent).not.toContain('Issue #');
    expect(shadow.textContent).not.toContain('View GitHub Issue');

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
});
