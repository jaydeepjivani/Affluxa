import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fire = vi.fn();

vi.mock('sweetalert2', () => ({
  default: {
    fire: (...args: unknown[]) => fire(...args),
  },
}));

import { confirmAction, notifyError, notifySuccess } from './sweet-alert';

function sourceFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      found.push(...sourceFiles(full));
      continue;
    }
    if (/\.(tsx|ts)$/.test(entry) && !/\.test\.(tsx|ts)$/.test(entry)) found.push(full);
  }
  return found;
}

beforeEach(() => {
  fire.mockReset();
});

describe('sweet alert dialogs', () => {
  it('asks for confirmation and reports the choice', async () => {
    fire.mockResolvedValueOnce({ isConfirmed: true });
    await expect(
      confirmAction({
        title: 'Delete this lead?',
        text: 'It will be removed from the list.',
        confirmText: 'Delete',
        danger: true,
      }),
    ).resolves.toBe(true);
    expect(fire).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Delete this lead?',
        text: 'It will be removed from the list.',
        icon: 'warning',
        showCancelButton: true,
        focusCancel: true,
        confirmButtonText: 'Delete',
        cancelButtonText: 'Cancel',
        reverseButtons: true,
      }),
    );

    fire.mockResolvedValueOnce({ isConfirmed: false });
    await expect(confirmAction({ title: 'Reset brand colors?', text: 'Defaults.', confirmText: 'Reset' })).resolves.toBe(
      false,
    );
    expect(fire).toHaveBeenLastCalledWith(expect.objectContaining({ focusCancel: false, confirmButtonText: 'Reset' }));
  });

  it('shows success and error notices without a cancel button', async () => {
    fire.mockResolvedValue({});
    await notifySuccess('Deleted', 'LD-9 was deleted. The deletion was written to the audit log.');
    expect(fire).toHaveBeenCalledWith(
      expect.objectContaining({
        icon: 'success',
        title: 'Deleted',
        text: 'LD-9 was deleted. The deletion was written to the audit log.',
        showCancelButton: false,
        confirmButtonText: 'OK',
      }),
    );
    await notifyError('Could not delete', 'Could not delete this lead.');
    expect(fire).toHaveBeenLastCalledWith(
      expect.objectContaining({
        icon: 'error',
        title: 'Could not delete',
        text: 'Could not delete this lead.',
        showCancelButton: false,
      }),
    );
  });

  it('keeps native confirm and alert out of the admin app', () => {
    const root = path.resolve(__dirname, '..');
    const hits = sourceFiles(root).filter((file) => /window\.(confirm|alert)\s*\(/.test(readFileSync(file, 'utf8')));
    expect(hits).toEqual([]);
  });
});
