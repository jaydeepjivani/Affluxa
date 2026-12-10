import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TrackingLinkRecord } from '@/lib/tracking/tracking-link-service';
import { TrackingLinksListScreen } from './page';
import { NewTrackingLinkScreen } from './new/page';

const user = { name: 'Ada Lovelace', detail: 'admin' };
const AFF = '11111111-1111-4111-8111-111111111111';
const CMP = '22222222-2222-4222-8222-222222222222';
const now = Date.parse('2026-11-20T10:00:00.000Z');
const link: TrackingLinkRecord = {
  id: '33333333-3333-4333-8333-333333333333',
  affiliate_id: AFF,
  campaign_id: CMP,
  landing_page_id: null,
  base_url: 'https://offers.example/quiz',
  generated_url: `https://offers.example/quiz?affiliate_id=${AFF}&campaign_id=${CMP}&click_id=clk_abc&sub1=fb`,
  click_id: 'clk_abc',
  params: { affiliate_id: AFF, campaign_id: CMP, click_id: 'clk_abc', sub1: 'fb' },
  created_by: null,
  created_at: '2026-11-19T09:00:00.000Z',
};
const action = async () => {};

describe('tracking links list', () => {
  const list = (params: Record<string, string>, result: Parameters<typeof TrackingLinksListScreen>[0]['result']) =>
    renderToStaticMarkup(
      createElement(TrackingLinksListScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'UTC',
        now,
        params,
        result,
        affiliates: [{ id: AFF, name: 'Northwind Media' }],
        campaigns: [{ id: CMP, name: 'Solar NL' }],
      }),
    );

  it('renders links with names, tags, KPIs and filters', () => {
    const html = list({}, { ok: true, value: [link] });
    expect(html).toContain('clk_abc');
    expect(html).toContain('Northwind Media');
    expect(html).toContain('Solar NL');
    expect(html).toContain('sub1=fb');
    expect(html).toContain('offers.example');
    expect(html).toContain('Last 7 days');
    for (const name of ['q', 'affiliate_id', 'campaign_id', 'pageSize']) expect(html).toContain(`name="${name}"`);
    expect(html).toContain('href="/tracking-links/new"');
    expect(html).toContain('href="/tracking-links/test"');
  });

  it('searches by name and filters by affiliate / campaign', () => {
    expect(list({ q: 'northwind' }, { ok: true, value: [link] })).toContain('clk_abc');
    expect(list({ q: 'clk_abc' }, { ok: true, value: [link] })).toContain('clk_abc');
    expect(list({ campaign_id: '44444444-4444-4444-8444-444444444444' }, { ok: true, value: [link] })).toContain('No links match these filters');
    // Filters applied in the query can leave nothing loaded: still a "no match", not "no links yet".
    expect(list({ affiliate_id: AFF }, { ok: true, value: [] })).toContain('No links match these filters');
  });

  it('marks figures as partial when the list hits the query cap', () => {
    const many = Array.from({ length: 500 }, (_, i) => ({ ...link, id: `id-${i}`, click_id: `clk_${i}` }));
    const html = list({}, { ok: true, value: many });
    expect(html).toContain('500+');
    expect(html).toContain('Newest 500 loaded');
  });

  it('keeps banners and states', () => {
    const saved = list({ saved: '1', click_id: 'clk_abc' }, { ok: true, value: [link] });
    expect(saved).toContain('Link generated (clk_abc).');
    expect(saved).toContain('Copy link');
    expect(saved).toContain('Create another');
    expect(list({ error: 'bad' }, { ok: true, value: [link] })).toContain('Could not generate link');
    expect(list({}, { ok: true, value: [] })).toContain('No generated links yet');
    expect(list({}, { ok: false, error: 'db down' })).toContain('Unable to load links');
  });
});

describe('create tracking link', () => {
  const screen = (params: Record<string, string>, extra: Partial<Parameters<typeof NewTrackingLinkScreen>[0]> = {}) =>
    renderToStaticMarkup(
      createElement(NewTrackingLinkScreen, {
        user,
        brand: 'AFFLUXA',
        params,
        affiliates: [{ id: AFF, name: 'Northwind Media' }],
        campaigns: [{ id: CMP, name: 'Solar NL' }],
        action,
        ...extra,
      }),
    );

  it('posts the same fields as before', () => {
    const html = screen({});
    for (const name of ['base_url', 'affiliate_id', 'campaign_id', 'sub1', 'sub2', 'sub3', 'sub4', 'sub5', 'source']) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toContain('Generate link');
    expect(html).toContain('Pick an affiliate, a campaign and a base URL');
    expect(html).toContain('Northwind Media');
  });

  it('falls back to UUID inputs and shows banners', () => {
    const html = screen({ error: 'base_url is required.', saved: '1', click_id: 'clk_1' }, { affiliates: [], campaigns: [] });
    expect(html).toContain('Could not generate link');
    expect(html).toContain('Link generated (clk_1).');
    expect(html).toContain('placeholder="Affiliate ID (UUID)"');
    expect(html).toContain('placeholder="Campaign ID (UUID)"');
    expect(screen({}, { campaignsTruncated: true })).toContain('Other campaign (enter UUID)');
    expect(screen({})).toContain('Other affiliate (enter UUID)');
  });
});
