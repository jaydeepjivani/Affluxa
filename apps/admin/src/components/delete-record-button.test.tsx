/** @vitest-environment happy-dom */
import { createElement } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const confirmAction = vi.fn();
const notifySuccess = vi.fn();
const notifyError = vi.fn();

vi.mock('@/app/clear-ui.module.css', () => ({
  default: { btn: 'btn', btnSm: 'btnSm', btnDanger: 'btnDanger' },
}));

vi.mock('@/components/sweet-alert', () => ({
  confirmAction: (...args: unknown[]) => confirmAction(...args),
  notifySuccess: (...args: unknown[]) => notifySuccess(...args),
  notifyError: (...args: unknown[]) => notifyError(...args),
}));

import { DeleteRecordButton } from './delete-record-button';
import { ConfirmSubmitButton } from './confirm-submit-button';

describe('record dialogs', () => {
  let root: Root;
  let container: HTMLDivElement;
  const reload = vi.fn();
  const assign = vi.fn();

  beforeEach(() => {
    confirmAction.mockReset();
    notifySuccess.mockReset();
    notifyError.mockReset();
    reload.mockReset();
    assign.mockReset();
    vi.stubGlobal('fetch', vi.fn());
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { reload, assign },
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  async function click(selector: string) {
    const target = container.querySelector(selector);
    if (!(target instanceof HTMLElement)) throw new Error(`missing ${selector}`);
    await act(async () => {
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
  }

  it('leaves the record in place when delete is cancelled', async () => {
    confirmAction.mockResolvedValue(false);
    act(() => {
      root.render(createElement(DeleteRecordButton, { resource: 'leads', id: 'lead 1', name: 'LD-9', kind: 'lead' }));
    });
    await click('button');
    expect(confirmAction).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Delete this lead?',
        text: '“LD-9” will be removed from the list. The deletion is written to the audit log.',
        confirmText: 'Delete',
        danger: true,
      }),
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(container.querySelector('button')?.textContent).toBe('Delete');
  });

  it('shows the success popup and reloads after a delete', async () => {
    confirmAction.mockResolvedValue(true);
    notifySuccess.mockResolvedValue(undefined);
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    act(() => {
      root.render(createElement(DeleteRecordButton, { resource: 'leads', id: 'lead 1', name: 'LD-9', kind: 'lead' }));
    });
    await click('button');
    expect(fetch).toHaveBeenCalledWith('/api/records/leads/lead%201', { method: 'DELETE' });
    expect(notifySuccess).toHaveBeenCalledWith('Deleted', 'LD-9 was deleted. The deletion was written to the audit log.');
    expect(reload).toHaveBeenCalledOnce();
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('shows the error popup and keeps the button usable when delete fails', async () => {
    confirmAction.mockResolvedValue(true);
    notifyError.mockResolvedValue(undefined);
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ error: 'In use' }), { status: 409 }));
    act(() => {
      root.render(createElement(DeleteRecordButton, { resource: 'campaigns', id: 'c1', name: '', kind: 'campaign' }));
    });
    await click('button');
    expect(notifyError).toHaveBeenCalledWith('Could not delete', 'In use');
    expect(reload).not.toHaveBeenCalled();
    expect(container.querySelector('button')?.textContent).toBe('Delete');
    expect(container.querySelector('button')?.hasAttribute('disabled')).toBe(false);
  });

  it('posts a sensitive form only after confirmation', async () => {
    const submitted = vi.fn((event: Event) => event.preventDefault());
    function Harness() {
      return createElement(
        'form',
        { onSubmit: submitted },
        createElement(ConfirmSubmitButton, { message: 'Archive this campaign?' }, 'Archive'),
      );
    }

    confirmAction.mockResolvedValue(false);
    act(() => {
      root.render(createElement(Harness));
    });
    await click('button');
    expect(submitted).not.toHaveBeenCalled();

    confirmAction.mockResolvedValue(true);
    await click('button');
    expect(confirmAction).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Please confirm', text: 'Archive this campaign?', confirmText: 'Continue', danger: true }),
    );
    expect(submitted).toHaveBeenCalledOnce();
  });
});
