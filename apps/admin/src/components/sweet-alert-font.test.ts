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
  it('sets the system mono stack on the title, message, and buttons', async () => {
    fire.mockResolvedValueOnce({ isConfirmed: false });
    await confirmAction({ title: 'Delete this lead?', text: 'Removed from the list.', confirmText: 'Delete', danger: true });

    const options = fire.mock.calls[0]?.[0] as { didOpen?: (popup: HTMLElement) => void };
    const popup = document.createElement('div');
    popup.innerHTML = '<h2 class="swal2-title"></h2><div class="swal2-html-container"></div><button class="swal2-styled"></button>';
    options.didOpen?.(popup);

    expect(popup.style.getPropertyValue('font-family')).toBe('var(--font-mono-stack)');
    expect(popup.style.getPropertyPriority('font-family')).toBe('important');
    for (const node of popup.querySelectorAll<HTMLElement>('.swal2-title, .swal2-html-container, button.swal2-styled')) {
      expect(node.style.getPropertyValue('font-family')).toBe('var(--font-mono-stack)');
      expect(node.style.getPropertyPriority('font-family')).toBe('important');
    }
  });
});
