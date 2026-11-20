import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AffiliateCampaignRecord } from '@affluxa/shared';
import { AssignmentsListScreen } from './page';
import { NewAssignmentScreen } from './new/page';

const user = { name: 'Ada Lovelace', detail: 'admin' };
const AFF = '11111111-1111-4111-8111-111111111111';
const CAMP = '22222222-2222-4222-8222-222222222222';
const affiliates = [{ id: AFF, name: 'Northwind Leads', status: 'active' }];
const campaigns = [{ id: CAMP, name: 'Solar NL', status: 'active' as const, payout_amount: 30, payout_currency: 'EUR', payout_model: 'CPA' as const }];
const row: AffiliateCampaignRecord = {
  id: '33333333-3333-4333-8333-333333333333',
  affiliate_id: AFF,
  campaign_id: CAMP,
  status: 'active',
  payout_amount: 35,
  payout_currency: 'EUR',
  payout_model: null,
  permissions: {},
  activated_at: null,
  deactivated_at: null,
  notes: '',
  created_at: '2026-11-01T10:00:00.000Z',
  updated_at: '2026-11-02T10:00:00.000Z',
};

function list(params: Record<string, string>, result: Parameters<typeof AssignmentsListScreen>[0]['result']) {
  return renderToStaticMarkup(
    createElement(AssignmentsListScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', params, result, allStatuses: null, affiliates, campaigns, history: null }),
  );
}

describe('assignments list', () => {
  it('shows names, override and effective payout, and keeps the status form', () => {
    const html = list({}, { ok: true, value: [row, { ...row, id: '44444444-4444-4444-8444-444444444444', status: 'inactive', payout_amount: null }] });
    expect(html).toContain('Affiliate campaign assignments');
    expect(html).toContain('Northwind Leads');
    expect(html).toContain('Solar NL');
    expect(html).toContain('35 EUR');
    expect(html).toContain('35.00 EUR · CPA');
    expect(html).toContain(`name="id" value="${row.id}"`);
    expect(html).toContain('Unassign');
    expect(html).toMatch(/value="active"[^>]*name="status"|name="status"[^>]*value="active"/);
    expect(html).toContain('name="affiliate_id"');
    expect(html).toContain('name="campaign_id"');
    expect(html).toContain('name="q"');
    expect(html).toContain('name="pageSize"');
    expect(html).toContain('href="/assignments?status=inactive"');
    expect(html).toContain('Active assignments');
  });

  it('keeps search matching on names and IDs', () => {
    expect(list({ q: 'northwind' }, { ok: true, value: [row] })).toContain('Solar NL');
    expect(list({ q: AFF.slice(0, 8) }, { ok: true, value: [row] })).toContain('Solar NL');
    expect(list({ q: 'zzz' }, { ok: true, value: [row] })).toContain('No assignments match these filters');
  });

  it('renders banners, empty and error states', () => {
    expect(list({ saved: '1' }, { ok: true, value: [row] })).toContain('Assignment saved.');
    expect(list({ error: 'Nope.' }, { ok: true, value: [row] })).toContain('Action failed');
    expect(list({}, { ok: true, value: [] })).toContain('No assignments yet');
    expect(list({}, { ok: false, error: 'Failed to list assignments.' })).toContain('Unable to load assignments');
  });
});

describe('new assignment', () => {
  function render(params: Record<string, string>, overrides: Partial<Parameters<typeof NewAssignmentScreen>[0]> = {}) {
    return renderToStaticMarkup(
      createElement(NewAssignmentScreen, { user, brand: 'AFFLUXA', params, affiliates, campaigns: { ok: true, value: campaigns, total: campaigns.length }, assignments: [row], ...overrides }),
    );
  }

  it('posts every field upsertAssignmentAction reads', () => {
    const html = render({});
    for (const name of ['affiliate_id', 'campaign_id', 'status', 'payout_amount', 'payout_currency', 'payout_model', 'permissions', 'notes']) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toContain('Save assignment');
    expect(html).toContain('Use campaign default');
  });

  it('prefills an existing pair from the query string', () => {
    const html = render({ affiliate_id: AFF, campaign_id: CAMP });
    expect(html).toContain('Already assigned.');
    expect(html).toContain('value="35"');
    expect(html).toContain('Current assignment');
  });

  it('shows error, unavailable and empty states', () => {
    expect(render({ error: 'payout_currency must be a 3-letter code.' })).toContain('Could not save assignment');
    expect(render({}, { campaigns: { ok: false, error: 'Failed to list campaigns.' } })).toContain('Campaigns unavailable');
    expect(render({}, { affiliates: [] })).toContain('Need affiliates and campaigns');
  });
});
