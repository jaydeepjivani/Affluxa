import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AffiliateProfileView } from '@affluxa/shared';
import { PortalProfileScreen } from './page';

const shell = {
  user: { name: 'Sam de Vries', email: 'sam@northwind-media.com' },
  company: { name: 'Northwind Media', detail: '3 active campaigns · EUR' },
  brand: 'Affluxa',
  greeting: 'Good morning, Sam',
};
const noop = async () => {};

const profile: AffiliateProfileView = {
  user_id: 'u1',
  email: 'sam@northwind-media.com',
  display_name: 'Sam de Vries',
  role: 'affiliate',
  is_active: true,
  company: {
    id: 'c1',
    name: 'Northwind Media',
    legal_name: 'Northwind Media B.V.',
    company_email: 'finance@northwind-media.com',
    company_address: 'Herengracht 182, Amsterdam',
    status: 'active',
  },
  editable: ['display_name'],
  read_only: ['email', 'company.name', 'company.legal_name', 'company.company_email', 'company.company_address', 'company.status', 'role'],
};

function render(query: Record<string, string> = {}, result: { ok: true; value: AffiliateProfileView } | { ok: false; error: string } = { ok: true, value: profile }) {
  return renderToStaticMarkup(createElement(PortalProfileScreen, { shell, result, query, actions: { updateName: noop, changePassword: noop } }));
}

describe('/portal/profile', () => {
  it('renders the canonical copy, the editable display name and read-only details', () => {
    const html = render();
    expect(html).toContain('Update display name and password. Company name, email and address are read-only.');
    expect(html).toContain('name="display_name"');
    expect(html).toContain('value="Sam de Vries"');
    expect(html).toContain('maxLength="200"');
    for (const value of ['Northwind Media B.V.', 'finance@northwind-media.com', 'Herengracht 182, Amsterdam', 'Managed by Affluxa']) expect(html).toContain(value);
    expect(html).toContain('aria-current="page"');
  });

  it('never makes email, company fields or role editable', () => {
    const html = render();
    const names = [...html.matchAll(/name="([^"]+)"/g)].map((m) => m[1]);
    expect(names.sort()).toEqual(['current_password', 'display_name', 'new_password']);
    expect(html).toMatch(/<input id="pf-email" readOnly="" aria-readonly="true" class="[^"]*" value="sam@northwind-media.com"\/>|<input[^>]*id="pf-email"[^>]*readOnly=""[^>]*>/);
    expect(html).not.toMatch(/<input[^>]*value="Northwind Media B\.V\."/);
  });

  it('renders the password form empty, with autocomplete hints and rules', () => {
    const html = render();
    expect(html).toContain('autoComplete="current-password"');
    expect(html.match(/autoComplete="new-password"/g)).toHaveLength(2);
    expect(html).not.toMatch(/type="password"[^>]*value="[^"]+"/);
    expect(html).toContain('10–128 characters');
    expect(html).toContain('Both new passwords match');
    expect(html).toContain('href="/reset-password"');
    expect(html).toContain('id="password"');
  });

  it('shows saved and error banners for each form', () => {
    expect(render({ saved: 'profile' })).toContain('Profile updated.');
    expect(render({ saved: 'password' })).toContain('Password changed.');
    const nameError = render({ form: 'profile', error: "Field 'email' is read-only and cannot be changed." });
    expect(nameError).toContain('Couldn&#x27;t save.');
    expect(nameError).toContain('Field &#x27;email&#x27; is read-only and cannot be changed.');
    const pwError = render({ form: 'password', error: 'PASSWORD_CHANGE_UNAVAILABLE: Supabase Auth is not configured in this environment.' });
    expect(pwError).toContain('Couldn&#x27;t change password.');
    expect(pwError).toContain('Password changes are not available in this environment yet.');
    expect(pwError).not.toContain('Couldn&#x27;t save.');
  });

  it('renders the error state', () => {
    const html = render({}, { ok: false, error: 'Company profile required.' });
    expect(html).toContain('We couldn&#x27;t load your profile');
    expect(html).toContain('Company profile required.');
    expect(html).not.toContain('name="display_name"');
  });
});
