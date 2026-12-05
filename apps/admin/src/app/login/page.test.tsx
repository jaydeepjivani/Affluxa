import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import LoginPage from './page';

async function render(params: { next?: string; error?: string }) {
  return renderToStaticMarkup(await LoginPage({ searchParams: Promise.resolve(params) }));
}

describe('login page', () => {
  it('keeps the sign-in form contract', async () => {
    const html = await render({});
    expect(html).toContain('Sign in');
    expect(html).toContain('For Affluxa admins, employees, and partners.');
    expect(html).toContain('name="email"');
    expect(html).toContain('autoComplete="username"');
    expect(html).toContain('name="password"');
    expect(html).toContain('autoComplete="current-password"');
    expect(html).toContain('name="next" value=""');
    expect(html).not.toContain('href="/reset-password"');
    expect(html).not.toContain('Forgot password?');
    expect(html).toContain('Contact an admin or super admin.');
    expect(html).toContain('Sign in');
  });

  it('passes ?next through and explains ?error', async () => {
    const html = await render({ next: '/leads', error: 'forbidden' });
    expect(html).toContain('name="next" value="/leads"');
    expect(html).toContain('Access not allowed.');
    expect(await render({ error: 'auth_callback_failed' })).toContain('Authentication is unavailable.');
    expect(await render({ error: 'inactive' })).toContain('Account inactive.');
    expect(await render({ error: 'profile_required' })).toContain('Account not linked to a company.');
  });
});
