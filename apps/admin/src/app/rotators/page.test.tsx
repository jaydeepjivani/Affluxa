import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { RotatorDestinationRecord, RotatorRecord } from '@affluxa/shared';
import { RotatorsListScreen } from './page';
import { NewRotatorScreen } from './new/page';
import { RotatorDetailScreen } from './[id]/page';

const user = { name: 'Ada Lovelace', detail: 'admin' };
const now = '2026-11-20T10:00:00.000Z';
const CMP = '22222222-2222-4222-8222-222222222222';
const LP = '55555555-5555-4555-8555-555555555555';
const rotator: RotatorRecord = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Solar NL · Mixed',
  slug: 'solar-nl',
  status: 'active',
  timezone: 'Europe/Amsterdam',
  notes: 'Owner: Mira',
  short_code: '482910337',
  created_at: now,
  updated_at: now,
};
const dest = (over: Partial<RotatorDestinationRecord>): RotatorDestinationRecord => ({
  id: '66666666-6666-4666-8666-666666666666',
  rotator_id: rotator.id,
  landing_page_id: LP,
  label: 'Quiz',
  weight: 3,
  daily_cap: 10,
  status: 'active',
  is_fallback: false,
  current_weight: 0,
  sort_order: 0,
  destination_url: 'https://offers.example/quiz?clk={click_id}',
  short_code: '109284756',
  created_at: now,
  updated_at: now,
  ...over,
});
const noop = async () => {};
const actions = { update: noop, status: noop, createDestination: noop, updateDestination: noop };

describe('rotators list', () => {
  const list = (params: Record<string, string>, result: Parameters<typeof RotatorsListScreen>[0]['result'], countRows = result.ok ? result.value : null) =>
    renderToStaticMarkup(createElement(RotatorsListScreen, { user, brand: 'AFFLUXA', now, params, result, countRows }));

  it('renders rotators with public link, status tabs and KPIs', () => {
    const html = list({}, { ok: true, value: [rotator] });
    expect(html).toContain('Solar NL · Mixed');
    expect(html).toContain('/r/solar-nl');
    expect(html).toContain('Europe/Amsterdam');
    expect(html).toContain('11:00 local');
    expect(html).toContain(`href="/rotators/${rotator.id}"`);
    expect(html).toContain('href="/rotators?status=paused"');
    expect(html).toContain('name="q"');
    expect(html).toContain('Routing clicks now');
  });

  it('keeps search params and states', () => {
    expect(list({ status: 'active' }, { ok: true, value: [rotator] })).toContain('name="status" value="active"');
    expect(list({}, { ok: true, value: [] })).toContain('No rotators yet');
    expect(list({ q: 'zzz' }, { ok: true, value: [] })).toContain('No rotators match these filters');
    expect(list({}, { ok: false, error: 'db down' }, null)).toContain('Unable to load rotators');
  });
});

describe('new rotator', () => {
  it('posts the same fields and shows the error state', () => {
    const html = renderToStaticMarkup(
      createElement(NewRotatorScreen, { user, brand: 'AFFLUXA', error: 'slug already exists', campaigns: [{ id: CMP, name: 'Solar NL' }], timezones: ['UTC'], action: noop }),
    );
    expect(html).toContain('Could not create rotator');
    for (const name of ['name', 'slug', 'status', 'timezone', 'campaign_ids', 'notes']) expect(html).toContain(`name="${name}"`);
    expect(html).toContain('checked="" value="draft"');
    expect(html).toContain('Solar NL');
    expect(html).toContain('Create rotator');
    expect(html).toContain('Add a campaign by ID');
    const typed = renderToStaticMarkup(createElement(NewRotatorScreen, { user, brand: 'AFFLUXA', campaigns: [], timezones: [], action: noop }));
    expect(typed).toContain('Campaign IDs (comma-separated UUIDs)');
  });
});

describe('rotator detail', () => {
  const analytics = {
    ok: true as const,
    value: {
      rotator_id: rotator.id,
      business_date: '2026-11-20',
      timezone: rotator.timezone,
      total_clicks: 40,
      total_accepted: 10,
      total_sold: 4,
      fallback_clicks: 2,
      conversion_rate: 0.25,
      destinations: [
        { destination_id: '66666666-6666-4666-8666-666666666666', label: 'Quiz', is_fallback: false, weight: 3, daily_cap: 10, clicks: 38, accepted: 10, sold: 4, conversion_rate: 0.26, caps_remaining: 0, actual_share: 0.95 },
      ],
    },
  };
  const detail = (destinations: RotatorDestinationRecord[], query: Record<string, string> = {}, an: typeof analytics | { ok: false; error: string } = analytics) =>
    renderToStaticMarkup(
      createElement(RotatorDetailScreen, {
        user,
        brand: 'AFFLUXA',
        result: { ok: true, value: { ...rotator, destinations, campaign_ids: [CMP] } },
        analytics: an,
        query,
        now,
        campaigns: [{ id: CMP, name: 'Solar NL' }],
        landingPages: [{ id: LP, campaign_id: CMP, label: 'Quiz page', destination_url: 'https://offers.example/quiz', assignable: true }],
        timezones: ['UTC', 'Europe/Amsterdam'],
        actions,
      }),
    );

  it('renders destinations, analytics, controls, configuration and warnings', () => {
    const html = detail([dest({}), dest({ id: '77777777-7777-4777-8777-777777777777', label: 'Backup', is_fallback: true, daily_cap: null, weight: 1 })]);
    expect(html).toContain('Public link /r/solar-nl · code 482910337 · Europe/Amsterdam');
    expect(html).toContain('FALLBACK');
    expect(html).toContain('10 / 10');
    expect(html).toContain('Capped today');
    expect(html).toContain('LP · Quiz page');
    expect(html).toContain('Code 109284756');
    expect(html).toContain('No eligible regular destination');
    expect(html).toContain('Resume / activate');
    expect(html).toContain('Archive this rotator?');
    expect(html).toContain('Destination analytics');
    expect(html).toContain('25.0%');
    expect(html).toContain('Business date <b>2026-11-20</b>');
    for (const name of ['id', 'name', 'slug', 'status', 'timezone', 'campaign_ids', 'notes']) expect(html).toContain(`name="${name}"`);
    expect(html).toContain(`href="/campaigns/${CMP}"`);
    expect(html).toContain('name="destination_id"');
    expect(html).toContain('Not listed? Campaign UUID');
  });

  it('keeps banners and states', () => {
    expect(detail([], { error: 'bad' })).toContain('Update failed');
    expect(detail([], { saved: '1' })).toContain('Saved.');
    expect(detail([])).toContain('No destinations');
    expect(detail([], {}, { ok: false, error: 'Analytics unavailable.' })).toContain('Analytics unavailable');
    expect(detail([dest({})])).toContain('No fallback');
    const missing = renderToStaticMarkup(
      createElement(RotatorDetailScreen, { user, brand: 'AFFLUXA', result: { ok: false, error: 'Rotator not found.' }, analytics: null, query: {} }),
    );
    expect(missing).toContain('Rotator unavailable');
    expect(missing).toContain('Rotator not found.');
  });
});
