import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CampaignRecord, LandingPageRecord } from '@affluxa/shared';
import { LandingPagesListScreen } from './page';
import { LandingPageDetailScreen } from './[id]/page';
import { NewLandingPageScreen } from './new/page';

const user = { name: 'Ada Lovelace', detail: 'admin' };
const CAMP = '22222222-2222-4222-8222-222222222222';
const lp: LandingPageRecord = {
  id: '66666666-6666-4666-8666-666666666666',
  campaign_id: CAMP,
  label: 'Solar quiz',
  destination_url: 'https://offers.example.com/solar?aff={affiliate_id}',
  status: 'approved',
  labels: ['quiz', 'nl'],
  health_status: 'healthy',
  health_checked_at: '2026-11-19T09:00:00.000Z',
  health_notes: 'OK',
  external_landing_page_id: 'CI4-LP-1',
  created_at: '2026-11-01T10:00:00.000Z',
  updated_at: '2026-11-02T10:00:00.000Z',
};
const campaign = { id: CAMP, name: 'Solar NL', status: 'active' } as CampaignRecord;
const campaignsResult = { ok: true as const, value: { items: [campaign], page: 1, pageSize: 100, total: 1, totalPages: 1 } };

describe('landing pages list', () => {
  const list = (params: Record<string, string>, result: Parameters<typeof LandingPagesListScreen>[0]['result']) =>
    renderToStaticMarkup(createElement(LandingPagesListScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', params, result, unfiltered: null, campaigns: [campaign] }));

  it('renders rows, tabs, filters and pagination', () => {
    const html = list({}, { ok: true, value: [lp, { ...lp, id: '7' + lp.id.slice(1), status: 'draft', label: 'Draft page' }] });
    expect(html).toContain('Solar quiz');
    expect(html).toContain('Solar NL');
    expect(html).toContain('offers.example.com');
    expect(html).toContain('in rotation');
    expect(html).toContain('href="/landing-pages?status=draft"');
    expect(html).toMatch(/Draft<span[^>]*>1<\/span>/);
    for (const name of ['q', 'campaign_id', 'assignable_only', 'pageSize']) expect(html).toContain(`name="${name}"`);
    expect(html).toContain('aria-label="Pagination"');
  });

  it('separates empty, no-match and error', () => {
    expect(list({}, { ok: true, value: [] })).toContain('No landing pages yet');
    expect(list({ assignable_only: '1' }, { ok: true, value: [] })).toContain('No landing pages match these filters');
    expect(list({}, { ok: false, error: 'Failed to list landing pages.' })).toContain('Unable to load landing pages');
  });
});

describe('landing page detail + new', () => {
  const fields = ['campaign_id', 'label', 'destination_url', 'status', 'labels', 'health_status', 'health_checked_at', 'health_notes', 'external_landing_page_id'];

  it('keeps every form field and offers quick actions', () => {
    const html = renderToStaticMarkup(
      createElement(LandingPageDetailScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', query: { saved: '1' }, pageResult: { ok: true, value: lp }, campaigns: campaignsResult, activity: [] }),
    );
    expect(html).toContain(`name="id" value="${lp.id}"`);
    for (const name of fields) expect(html).toContain(`name="${name}"`);
    expect(html).toContain('Changes saved.');
    expect(html).toContain('Disable this landing page?');
    expect(html).toMatch(/name="status" value="disabled"|value="disabled"[^>]*name="status"/);
    expect(html).toContain('Assignable');
  });

  it('shows unavailable and new-page states', () => {
    expect(
      renderToStaticMarkup(
        createElement(LandingPageDetailScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', query: {}, pageResult: { ok: false, error: 'Landing page not found.' }, campaigns: campaignsResult, activity: null }),
      ),
    ).toContain('Landing page unavailable');
    const html = renderToStaticMarkup(createElement(NewLandingPageScreen, { user, brand: 'AFFLUXA', error: 'label is required.', campaigns: campaignsResult }));
    expect(html).toContain('Could not create landing page');
    for (const name of fields) expect(html).toContain(`name="${name}"`);
    expect(html).not.toContain('name="id"');
    expect(renderToStaticMarkup(createElement(NewLandingPageScreen, { user, brand: 'AFFLUXA', campaigns: { ok: true, value: { ...campaignsResult.value, items: [] } } }))).toContain('Create a campaign first');
  });
});
