import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CampaignRecord } from '@affluxa/shared';
import { CampaignsListScreen } from './page';
import { CampaignDetailScreen } from './[id]/page';
import { NewCampaignScreen } from './new/page';

const user = { name: 'Ada Lovelace', detail: 'admin' };
const campaign: CampaignRecord = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Solar NL',
  vertical: 'Solar',
  category: 'Residential',
  status: 'active',
  payout_amount: 30,
  payout_currency: 'EUR',
  payout_model: 'CPA',
  daily_cap: 50,
  total_cap: 1000,
  allowed_regions: ['NL', 'BE', 'DE', 'FR'],
  external_campaign_id: 'CI4-77',
  availability_notes: 'Weekdays only',
  starts_at: '2026-11-01T08:00:00.000Z',
  ends_at: null,
  tracking_domain_id: null,
  hostname: 'leads.adafftech.com',
  created_at: '2026-10-01T10:00:00.000Z',
  updated_at: '2026-11-02T10:00:00.000Z',
};
const page = (items: CampaignRecord[]) => ({ ok: true as const, value: { items, page: 1, pageSize: 25, total: items.length, totalPages: 1 } });
const now = '2026-11-20T12:00:00.000Z';

describe('campaigns list', () => {
  const list = (params: Record<string, string>, result: Parameters<typeof CampaignsListScreen>[0]['result'], counts = { draft: 1, active: 2, paused: 0, archived: 1 }) =>
    renderToStaticMarkup(createElement(CampaignsListScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', params, result, counts, now }));

  it('renders rows, tabs with counts, search and pagination', () => {
    const html = list({}, page([campaign]));
    expect(html).toContain('Solar NL');
    expect(html).toContain('CI4-77');
    expect(html).toContain('Adafftech');
    expect(html).toContain('30 EUR');
    expect(html).toContain('+1');
    expect(html).toContain('Live');
    expect(html).toContain(`href="/campaigns/${campaign.id}"`);
    expect(html).toContain('href="/campaigns?status=paused"');
    expect(html).toMatch(/All<span[^>]*>4<\/span>/);
    expect(html).toContain('name="q"');
    expect(html).toContain('name="pageSize"');
    expect(html).toContain('aria-label="Pagination"');
    expect(html).toContain('href="/campaigns/new"');
  });

  it('keeps search and page size on tab links; separates empty, no-match and error', () => {
    expect(list({ q: 'sol', pageSize: '50' }, page([campaign]))).toContain('href="/campaigns?q=sol&amp;pageSize=50&amp;status=draft"');
    expect(list({}, page([]))).toContain('No campaigns yet');
    expect(list({ q: 'zzz' }, page([]))).toContain('No campaigns match these filters');
    expect(list({}, { ok: false, error: 'Failed to list campaigns.' })).toContain('Unable to load campaigns');
  });
});

describe('campaign detail', () => {
  const detail = (query: Record<string, string>, result: Parameters<typeof CampaignDetailScreen>[0]['result']) =>
    renderToStaticMarkup(
      createElement(CampaignDetailScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'UTC',
        query,
        result,
        linked: { assignments: 3, activeAssignments: 2, profiles: 0, landingPages: 1 },
        activity: [{ id: 'a', when: '02 Nov 2026, 10:00', action: 'campaign.update', detail: 'keys: name' }],
        now,
      }),
    );

  it('keeps every form field and lifecycle action', () => {
    const html = detail({ saved: '1' }, { ok: true, value: campaign });
    for (const name of [
      'id', 'name', 'vertical', 'category', 'status', 'payout_amount', 'payout_currency', 'payout_model', 'daily_cap',
      'total_cap', 'allowed_regions', 'external_campaign_id', 'hostname', 'tracking_domain_id', 'availability_notes', 'starts_at', 'ends_at',
    ]) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toContain('Changes saved.');
    expect(html).toMatch(/value="paused"[^>]*>Pause|name="status" value="paused"/);
    expect(html).toContain('Archive this campaign? Archived is terminal.');
    expect(html).toContain('Not ready for traffic.');
    expect(html).toContain('Host: Adafftech');
    expect(html).toContain('campaign.update');
    expect(html).toContain(`href="/assignments?campaign_id=${campaign.id}"`);
  });

  it('shows the action error and unavailable states', () => {
    expect(detail({ error: 'Invalid status transition from active to draft.' }, { ok: true, value: campaign })).toContain('Action failed');
    expect(detail({}, { ok: false, error: 'Campaign not found.' })).toContain('Campaign unavailable');
  });
});

describe('new campaign', () => {
  it('renders the create form, summary and error', () => {
    const html = renderToStaticMarkup(createElement(NewCampaignScreen, { user, brand: 'AFFLUXA', error: 'name is required.' }));
    expect(html).toContain('Could not create campaign');
    expect(html).toContain('Create campaign');
    expect(html).toContain('Summary');
    expect(html).not.toContain('name="id"');
    expect(html).toMatch(/<option value="draft" selected="">/);
  });
});
