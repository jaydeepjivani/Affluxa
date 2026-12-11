import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AffiliateAdminRecord } from '@affluxa/shared';
import { AffiliateForm } from './affiliate-form';
import { AffiliateStatusActions } from './affiliate-status-actions';
import { AffiliatesTable } from './affiliates-table';

const affiliate: AffiliateAdminRecord = {
  id: '11111111-2222-3333-4444-555555555555',
  name: 'Northwind Leads',
  legal_name: 'Northwind Leads B.V.',
  company_email: 'ops@northwind.example',
  company_address: 'Keizersgracht 1, Amsterdam',
  primary_contact_name: 'Sam Visser',
  status: 'suspended',
  external_affiliate_id: 'NW-1042',
  manager_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  manager_dba: 'North Desk',
  manager_display_name: 'Ada',
  internal_notes: 'Pays late',
  created_at: '2026-10-01T10:00:00.000Z',
  updated_at: '2026-11-01T10:00:00.000Z',
  users: [
    { id: 'u1', email: 'a@northwind.example', display_name: 'Ann', is_active: true, role: 'affiliate' },
    { id: 'u2', email: 'b@northwind.example', display_name: null, is_active: false, role: 'affiliate' },
  ],
};

const noop = async () => {};

describe('AffiliateForm', () => {
  it('posts every field the create/update actions read', () => {
    const html = renderToStaticMarkup(
      createElement(AffiliateForm, { action: noop, affiliate, submitLabel: 'Save changes' }),
    );
    expect(html).toContain(`name="id" value="${affiliate.id}"`);
    for (const name of [
      'name', 'legal_name', 'company_email', 'company_address', 'primary_contact_name',
      'external_affiliate_id', 'status', 'internal_notes',
    ]) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toContain('value="Northwind Leads"');
    expect(html).toContain('Pays late');
    expect(html).toMatch(/<option value="suspended" selected="">/);
    expect(html).toContain('Save changes');
    expect(html).toContain('Discard');
  });

  it('offers the employee DBA as the manager', () => {
    const html = renderToStaticMarkup(
      createElement(AffiliateForm, {
        action: noop,
        affiliate,
        submitLabel: 'Save changes',
        managers: [{ id: affiliate.manager_id!, label: 'North Desk · Ada' }],
      }),
    );
    expect(html).toContain('name="manager_id"');
    expect(html).toContain('North Desk · Ada');
    expect(html).toContain('Unassigned');
  });

  it('keeps the manager locked for an employee', () => {
    const html = renderToStaticMarkup(
      createElement(AffiliateForm, { action: noop, affiliate, submitLabel: 'Save changes', lockManager: true }),
    );
    expect(html).toContain('North Desk');
    expect(html).not.toContain('name="manager_id"');
  });

  it('has no id and defaults status to active when creating', () => {
    const html = renderToStaticMarkup(
      createElement(AffiliateForm, { action: noop, submitLabel: 'Create affiliate', cancelHref: '/affiliates' }),
    );
    expect(html).not.toContain('name="id"');
    expect(html).toMatch(/<option value="active" selected="">/);
    expect(html).toContain('href="/affiliates"');
    expect(html).toContain('Create affiliate');
    expect(html).toContain('name="password"');
    expect(html).toContain('name="password_confirm"');
    expect(html).toContain('autoComplete="new-password"');
    expect(html).toContain('Portal password');
    expect(html).toContain('name="hostname"');
    expect(html).toContain('Adafftech');
    expect(html).toContain('Adtekneka');
  });

  it('keeps the password off the edit form', () => {
    const html = renderToStaticMarkup(
      createElement(AffiliateForm, { action: noop, affiliate, submitLabel: 'Save changes' }),
    );
    expect(html).not.toContain('name="password"');
    expect(html).not.toContain('Portal password');
  });
});

describe('AffiliateStatusActions', () => {
  it('submits id + status like the original quick status form', () => {
    const html = renderToStaticMarkup(
      createElement(AffiliateStatusActions, {
        action: noop,
        affiliateId: affiliate.id,
        affiliateName: affiliate.name,
        current: 'suspended',
      }),
    );
    expect(html).toContain(`name="id" value="${affiliate.id}"`);
    expect(html).toMatch(/type="submit"[^>]*name="status"[^>]*value="active"|value="active"[^>]*name="status"/);
    expect(html).toContain('Suspend');
    expect(html).toContain('Deactivate');
    expect(html).toContain('aria-pressed="true"');
  });
});

describe('AffiliatesTable', () => {
  it('renders the table columns and links to the detail page', () => {
    const html = renderToStaticMarkup(
      createElement(AffiliatesTable, { rows: [{ ...affiliate, createdLabel: '01 Oct 2026' }] }),
    );
    expect(html).toContain(affiliate.id);
    expect(html).toMatch(
      new RegExp(
        `<b[^>]*>${affiliate.id}</b><span[^>]*>Northwind Leads</span><span[^>]*>Northwind Leads B\\.V\\.</span>`,
      ),
    );
    expect(html).toContain('ops@northwind.example');
    expect(html).toContain('Sam Visser');
    expect(html).toContain('North Desk');
    expect(html).toMatch(/Ada<\/span><span[^>]*>North Desk<\/span>/);
    expect(html).toContain('Suspended');
    expect(html).not.toContain('>External ID<');
    expect(html).not.toContain('>Users<');
    expect(html).toContain(`href="/affiliates/${affiliate.id}"`);
    expect(html).toContain('01 Oct 2026');
  });
});
