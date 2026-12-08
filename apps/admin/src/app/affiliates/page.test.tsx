import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AffiliateAdminRecord } from '@affluxa/shared';
import { AffiliatesListScreen } from './page';
import { AffiliateDetailScreen } from './[id]/page';
import { NewAffiliateScreen } from './new/page';

const user = { name: 'Ada Lovelace', detail: 'admin' };
const base: AffiliateAdminRecord = {
  id: '11111111-2222-3333-4444-555555555555',
  name: 'Northwind Leads',
  legal_name: null,
  company_email: 'ops@northwind.example',
  company_address: null,
  primary_contact_name: null,
  status: 'active',
  external_affiliate_id: 'NW-1042',
  manager_id: null,
  manager_dba: null,
  manager_display_name: null,
  internal_notes: '',
  created_at: '2026-10-01T10:00:00.000Z',
  updated_at: '2026-11-01T10:00:00.000Z',
  users: [{ id: 'u1', email: 'a@northwind.example', display_name: 'Ann', is_active: true, role: 'affiliate' }],
};
const rows = [base, { ...base, id: '22222222-2222-3333-4444-555555555555', name: 'Bravo Media', status: 'suspended' as const }];

function list(params: Record<string, string>, result: Parameters<typeof AffiliatesListScreen>[0]['result'], allStatuses = null as Parameters<typeof AffiliatesListScreen>[0]['allStatuses']) {
  return renderToStaticMarkup(
    createElement(AffiliatesListScreen, { user, brand: 'AFFLUXA', timezone: 'Europe/Amsterdam', params, result, allStatuses }),
  );
}

describe('affiliates list', () => {
  it('renders rows, status counts, search and pagination', () => {
    const html = list({}, { ok: true, value: rows });
    expect(html).toContain('Affiliates');
    expect(html).toContain('href="/affiliates/new"');
    expect(html).toContain('Northwind Leads');
    expect(html).toContain('Bravo Media');
    expect(html).toContain('name="q"');
    expect(html).toContain('name="pageSize"');
    expect(html).toContain('href="/affiliates?status=suspended"');
    expect(html).toMatch(/Suspended<span[^>]*>1<\/span>/);
    expect(html).toContain('aria-label="Pagination"');
    expect(html).toContain('aria-current="page"');
  });

  it('keeps the search and page size when switching status, and counts from the unfiltered query', () => {
    const html = list(
      { q: 'north', status: 'suspended', pageSize: '50' },
      { ok: true, value: [rows[1]] },
      { ok: true, value: rows },
    );
    expect(html).toContain('href="/affiliates?q=north&amp;pageSize=50&amp;status=active"');
    expect(html).toContain('name="status" value="suspended"');
    expect(html).toMatch(/All<span[^>]*>2<\/span>/);
  });

  it('filters and sorts by the manager DBA for admin', () => {
    const html = list(
      { manager: 'emp-1', sort: 'manager' },
      {
        ok: true,
        value: [
          { ...rows[1], manager_dba: 'Bravo Desk' },
          { ...base, manager_dba: 'Alpha Desk' },
        ],
      },
      null,
    );
    const withFilter = renderToStaticMarkup(
      createElement(AffiliatesListScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'Europe/Amsterdam',
        params: {},
        result: { ok: true, value: rows },
        allStatuses: null,
        showManagerFilter: true,
        managers: [{ id: 'emp-1', label: 'North Desk · Ada' }],
      }),
    );
    expect(withFilter).toContain('name="manager"');
    expect(withFilter).toContain('North Desk · Ada');
    expect(withFilter).toContain('Unassigned');
    expect(html).toContain('Alpha Desk');
    expect(html.indexOf('Alpha Desk')).toBeLessThan(html.indexOf('Bravo Desk'));
  });

  it('distinguishes empty, no-match and error states', () => {
    expect(list({}, { ok: true, value: [] })).toContain('No affiliates yet');
    expect(list({ q: 'zzz' }, { ok: true, value: [] })).toContain('No affiliates match these filters');
    expect(list({}, { ok: false, error: 'Failed to list affiliates.' })).toContain('Unable to load affiliates');
  });
});

describe('affiliate detail', () => {
  function detail(query: Record<string, string>, result: Parameters<typeof AffiliateDetailScreen>[0]['result']) {
    return renderToStaticMarkup(
      createElement(AffiliateDetailScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'UTC',
        query,
        result,
        assignments: [{ id: 'a1', campaign: 'Solar NL', payout: '35 EUR · cpa', active: true }],
        activity: [{ id: 'l1', when: '01 Nov 2026, 10:00', action: 'affiliate.update', detail: 'status: active' }],
      }),
    );
  }

  it('keeps every action form wired', () => {
    const html = detail({ saved: '1' }, { ok: true, value: base });
    expect(html).toContain('Changes saved.');
    expect(html).toContain('Save changes');
    expect(html).toContain('Send password reset');
    expect(html).toContain('Change password');
    expect(html).toContain('name="password"');
    expect(html).toContain('name="password_confirm"');
    expect(html).toContain('Update password');
    expect(html).toContain('name="user_id" value="u1"');
    expect(html).toContain('name="display_name"');
    expect(html).toContain('Send invitation');
    expect(html).toContain('Solar NL');
    expect(html).toContain('affiliate.update');
    expect(html).toContain('aria-label="From"');
    expect(html).toContain('aria-label="To"');
    expect(html).toContain('10 / page');
    expect(html).toContain('Showing 1–1 of 1');
    expect(html).toContain('href="/affiliates"');
  });

  it('shows banners and the unavailable state', () => {
    expect(detail({ error: 'Nope.' }, { ok: true, value: base })).toContain('Action failed');
    expect(detail({ invited: '1' }, { ok: true, value: base })).toContain('Invitation sent.');
    expect(detail({ reset: '1' }, { ok: true, value: base })).toContain('Password reset email requested.');
    expect(detail({ password: '1' }, { ok: true, value: base })).toContain('Password updated.');
    expect(detail({}, { ok: false, error: 'Affiliate not found.' })).toContain('Affiliate unavailable');
    const noUsers = detail({}, { ok: true, value: { ...base, users: [] } });
    expect(noUsers).toContain('No portal login yet.');
    expect(noUsers).not.toContain('Update password');
  });
});

describe('new affiliate', () => {
  it('renders the create form and error', () => {
    const html = renderToStaticMarkup(createElement(NewAffiliateScreen, { user, brand: 'AFFLUXA', error: 'name is required.' }));
    expect(html).toContain('New affiliate');
    expect(html).toContain('Could not create affiliate');
    expect(html).toContain('name is required.');
    expect(html).toContain('Create affiliate');
    expect(html).toContain('name="password"');
    expect(html).toContain('After you create it');
  });
});
