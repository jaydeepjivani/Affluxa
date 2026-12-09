/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fire = vi.fn();

vi.mock('sweetalert2', () => ({
  default: {
    fire: (...args: unknown[]) => fire(...args),
  },
}));

import { confirmAction } from './sweet-alert';

beforeEach(() => {
  fire.mockReset();
  document.body.innerHTML = '';
});

describe('sweet alert font', () => {
  it('copies the page theme font onto the title, message, and buttons', async () => {
    const theme = document.createElement('div');
    theme.dataset.theme = 'light';
    theme.style.fontFamily = 'Manrope, system-ui, sans-serif';
    document.body.appendChild(theme);

    fire.mockResolvedValueOnce({ isConfirmed: false });
    await confirmAction({ title: 'Delete this lead?', text: 'Removed from the list.', confirmText: 'Delete', danger: true });

    const options = fire.mock.calls[0]?.[0] as { didOpen?: (popup: HTMLElement) => void };
    const popup = document.createElement('div');
    popup.innerHTML = '<h2 class="swal2-title"></h2><div class="swal2-html-container"></div><button class="swal2-styled"></button>';
    options.didOpen?.(popup);

    const family = 'Manrope, system-ui, sans-serif';
    expect(popup.style.fontFamily).toBe(family);
    for (const node of popup.querySelectorAll<HTMLElement>('.swal2-title, .swal2-html-container, button.swal2-styled')) {
      expect(node.style.fontFamily).toBe(family);
    }
  });
});
