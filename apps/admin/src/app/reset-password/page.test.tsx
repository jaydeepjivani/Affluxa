import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { passwordScore } from '@/components/reset-password-flow';
import ResetPasswordPage from './page';

async function render(params: { step?: string }) {
  return renderToStaticMarkup(await ResetPasswordPage({ searchParams: Promise.resolve(params) }));
}

describe('reset password page', () => {
  it('starts on the request step with the email form', async () => {
    const html = await render({});
    expect(html).toContain('Reset password');
    expect(html).toContain('Request reset link');
    expect(html).toContain('name="email"');
    expect(html).toContain('Send reset link');
    expect(html).toContain('href="/login"');
  });

  it('opens the set-password step for users returning from the email link', async () => {
    const html = await render({ step: 'set' });
    expect(html).toContain('Set new password');
    expect(html).toContain('name="password"');
    expect(html).toContain('name="confirm"');
    expect(html).toContain('autoComplete="new-password"');
    expect(html).toContain('Update password');
  });

  it('scores password strength for the meter', () => {
    expect(passwordScore('')).toBe(0);
    expect(passwordScore('abcdefgh')).toBe(1);
    expect(passwordScore('Abcdefgh1!')).toBe(4);
  });
});
