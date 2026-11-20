import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { LeadDetail } from '@affluxa/shared';
import { LeadsListScreen } from './page';
import { LeadDetailScreen } from './[id]/page';

const user = { name: 'Ada Lovelace', detail: 'admin' };
const lead: LeadDetail = {
  id: '77777777-7777-4777-8777-777777777777',
  integration_id: '88888888-8888-4888-8888-888888888888',
  external_lead_id: 'CI4-1001',
  campaign_external_id: 'CMP-1',
  affiliate_external_id: 'AFF-1',
  campaign_id: '22222222-2222-4222-8222-222222222222',
  affiliate_id: null,
  status: 'sold',
  region: 'NH',
  country: 'NL',
  payout: 30,
  currency: 'EUR',
  filter_reason: null,
  tracking: { click_id: 'c_123', subid: 'fb' },
  fields: { postcode: '1011AB' },
  metadata: {},
  source_occurred_at: '2026-11-19T09:00:00.000Z',
  accepted_at: null,
  sold_at: null,
  last_event_id: 'evt_9',
  last_event_occurred_at: '2026-11-19T09:05:00.000Z',
  created_at: '2026-11-19T09:00:00.000Z',
  updated_at: '2026-11-19T09:05:00.000Z',
  status_history: [{ id: 's1', lead_id: 'l', integration_id: 'i', event_id: 'evt_1', from_status: null, to_status: 'sold', occurred_at: '2026-11-19T09:00:00.000Z', received_at: '' }],
  payout_history: [],
  filter_logs: [],
};
const pageOf = (items: LeadDetail[]) => ({ ok: true as const, value: { items, page: 1, pageSize: 25, total: items.length, totalPages: 1 } });

describe('leads list', () => {
  const list = (params: Record<string, string>, result: Parameters<typeof LeadsListScreen>[0]['result']) =>
    renderToStaticMarkup(
      createElement(LeadsListScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', params, result, campaigns: [{ id: lead.campaign_id!, name: 'Solar NL' }], affiliates: [] }),
    );

  it('renders rows with names, tracking and all filters', () => {
    const html = list({}, pageOf([lead]));
    expect(html).toContain('CI4-1001');
    expect(html).toContain('Solar NL');
    expect(html).toContain('AFF-1');
    expect(html).toContain('30 EUR');
    expect(html).toContain('click=');
    expect(html).toContain('ADMIN ONLY');
    for (const name of ['q', 'country', 'click_id', 'campaign_id', 'affiliate_id', 'pageSize']) expect(html).toContain(`name="${name}"`);
    expect(html).toContain('href="/leads?status=sold"');
  });

  it('keeps region / external_lead_id filters and shows states', () => {
    const html = list({ region: 'NH', external_lead_id: 'CI4' }, pageOf([lead]));
    expect(html).toContain('name="region" value="NH"');
    expect(html).toContain('name="external_lead_id" value="CI4"');
    expect(list({}, pageOf([]))).toContain('No synchronized leads');
    expect(list({ country: 'XX' }, pageOf([]))).toContain('No leads match these filters');
    expect(list({}, { ok: false, error: 'status filter is invalid.' })).toContain('Unable to load leads');
  });
});

describe('lead detail', () => {
  it('shows summary, history, fields, tracking and the audit notice', () => {
    const html = renderToStaticMarkup(createElement(LeadDetailScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', result: { ok: true, value: lead } }));
    expect(html).toContain('Lead <span');
    expect(html).toContain('CI4-1001');
    expect(html).toContain('lead.view');
    expect(html).toContain('postcode');
    expect(html).toContain('1011AB');
    expect(html).toContain('Status → sold');
    expect(html).toContain('c_123');
    expect(html).toContain('href="/campaigns/22222222-2222-4222-8222-222222222222"');
  });

  it('shows load errors', () => {
    expect(renderToStaticMarkup(createElement(LeadDetailScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', result: { ok: false, error: 'Failed.' } }))).toContain('Unable to load lead');
  });
});
