import { describe, expect, it } from 'vitest';
import type { AffiliateDashboardAggregates } from '@affluxa/shared';
import type { AffiliateOwnLinks } from '@affluxa/shared';
import {
  breakdownRows,
  dashboardCampaignLinks,
  dashboardHref,
  isEmptyDashboard,
  latestInvoice,
  portalBreakdown,
  portalPeriod,
  portalSubid,
  postbackHealth,
} from './dashboard-view';

const CMP = '22222222-2222-4222-8222-222222222222';
const LP = '33333333-3333-4333-8333-333333333333';

const row = (key: string, over = {}) => ({ key, label: key, clicks: 3, sent: 10, accepted: 4, sold: 2, filtered: 3, payout: 70, ...over });

const aggregates = (over: Partial<AffiliateDashboardAggregates> = {}): AffiliateDashboardAggregates => ({
  affiliate_id: 'aff',
  period: 'daily',
  timezone: 'UTC',
  period_start: '2026-11-20',
  period_end: '2026-11-20',
  sent: 10,
  accepted: 4,
  sold: 2,
  filtered: 3,
  clicks: 6,
  payout: 70,
  currency: 'EUR',
  sell_rate: 0.5,
  by_campaign: [row(CMP), row('unknown', { accepted: 0, sold: 0 })],
  by_landing_page: [row(LP), row('unknown')],
  by_sub_source: [row('fb'), row('direct')],
  ...over,
});

describe('portal dashboard view', () => {
  it('parses period and breakdown like the API (unknown → defaults)', () => {
    expect(portalPeriod('weekly')).toBe('weekly');
    expect(portalPeriod('yearly')).toBe('daily');
    expect(portalPeriod(undefined)).toBe('daily');
    expect(portalBreakdown('sub_source')).toBe('sub_source');
    expect(portalBreakdown('leads')).toBe('campaign');
    expect(portalSubid(undefined)).toBe('subid2');
    expect(portalSubid('subid')).toBe('subid2');
    expect(portalSubid('subid3')).toBe('subid3');
    expect(dashboardHref('monthly', 'campaign')).toBe('/portal/dashboard?period=monthly');
    expect(dashboardHref('all_time', 'landing_page')).toBe('/portal/dashboard?period=all_time&by=landing_page');
    expect(dashboardHref('weekly', 'sub_source')).toBe('/portal/dashboard?period=weekly&by=sub_source');
    expect(dashboardHref('weekly', 'sub_source', 'subid1')).toBe('/portal/dashboard?period=weekly&by=sub_source&sub=subid1');
    expect(dashboardHref('weekly', 'campaign', 'subid1')).toBe('/portal/dashboard?period=weekly');
  });

  it('detects an empty period', () => {
    expect(isEmptyDashboard(aggregates())).toBe(false);
    expect(isEmptyDashboard({ sent: 0, accepted: 0, sold: 0, filtered: 0, payout: 0 })).toBe(true);
    expect(isEmptyDashboard({ clicks: 2, sent: 0, accepted: 0, sold: 0, filtered: 0, payout: 0 })).toBe(false);
  });

  it('labels breakdown rows and computes a zero-safe sell rate', () => {
    const campaigns = breakdownRows(aggregates(), 'campaign', { [CMP]: 'Solar NL' });
    expect(campaigns[0]).toMatchObject({ label: 'Solar NL', sub: null, sellRate: 0.5 });
    expect(campaigns[1]).toMatchObject({ label: 'Unattributed', sellRate: null });
    expect(breakdownRows(aggregates(), 'campaign')[0]).toMatchObject({ label: 'Campaign', sub: '22222222…' });
    const pages = breakdownRows(
      aggregates({
        by_landing_page: [row('https://offer.example/lp?x=1'), row('unknown')],
      }),
      'landing_page',
    );
    expect(pages.map((p) => p.label)).toEqual(['https://offer.example/lp?x=1', 'No landing page']);
    const subs = breakdownRows(aggregates(), 'sub_source');
    expect(subs.map((p) => p.label)).toEqual(['fb', 'Direct']);
  });

  it('summarises postback health as counts over the last 7 days', () => {
    const now = new Date('2026-11-20T12:00:00Z');
    const health = postbackHealth(
      [{ status: 'active' }, { status: 'disabled' }],
      [
        { outcome: 'success', created_at: '2026-11-19T10:00:00Z', response_status: 200 },
        { outcome: 'failed', created_at: '2026-11-18T10:00:00Z', response_status: 500 },
        { outcome: 'failed', created_at: '2026-11-19T11:00:00Z', response_status: 503 },
        { outcome: 'skipped', created_at: '2026-11-19T11:00:00Z', response_status: null },
        { outcome: 'success', created_at: '2026-11-01T10:00:00Z', response_status: 200 },
      ],
      now,
    );
    expect(health).toEqual({
      endpoints: 2,
      active: 1,
      attempts: 3,
      delivered: 1,
      failed: 2,
      rate: 1 / 3,
      lastFailureAt: '2026-11-19T11:00:00Z',
      lastFailureStatus: 503,
      days: 7,
    });
    expect(Object.keys(health)).not.toContain('external_lead_id');
    expect(postbackHealth([], [], now).rate).toBeNull();
  });

  it('picks the latest invoice by period end', () => {
    expect(latestInvoice([])).toBeNull();
    const a = { id: 'a', period_end: '2026-09-30', created_at: '2026-10-01T00:00:00Z' };
    const b = { id: 'b', period_end: '2026-10-31', created_at: '2026-11-01T00:00:00Z' };
    expect(latestInvoice([a, b])?.id).toBe('b');
  });

  it('lists campaign links only on the dashboard card', () => {
    const own: AffiliateOwnLinks = {
      campaigns: [
        { kind: 'campaign', campaign_id: 'c1', campaign_name: 'Remodelling.Homes - Roofing', campaign_status: 'active', assignment_status: 'active', tracking_url: 'https://go.example/r/rh-roofing', click_id: '', macros_guidance: [] },
        { kind: 'campaign', campaign_id: 'c2', campaign_name: 'Second', campaign_status: 'active', assignment_status: 'active', tracking_url: 'https://go.example/r/second', click_id: '', macros_guidance: [] },
        { kind: 'campaign', campaign_id: 'c3', campaign_name: 'Third', campaign_status: 'active', assignment_status: 'active', tracking_url: 'https://go.example/r/third', click_id: '', macros_guidance: [] },
        { kind: 'campaign', campaign_id: 'c4', campaign_name: 'Fourth', campaign_status: 'active', assignment_status: 'active', tracking_url: 'https://go.example/r/fourth', click_id: '', macros_guidance: [] },
      ],
      rotators: [
        { kind: 'rotator', rotator_id: 'r1', rotator_name: 'RH - Roofing', rotator_slug: 'rh-roofing', campaign_id: 'c1', campaign_name: 'Remodelling.Homes - Roofing', public_url: 'https://go.example/r/rh-roofing' },
        { kind: 'rotator', rotator_id: 'r2', rotator_name: 'M04 smoke rotator', rotator_slug: 'smoke', campaign_id: 'c9', campaign_name: 'Smoke campaign', public_url: 'https://go.example/r/smoke' },
      ],
    };
    const links = dashboardCampaignLinks(own);
    expect(links.map((link) => link.name)).toEqual(['Remodelling.Homes - Roofing', 'Second', 'Third']);
    expect(links.every((link) => link.kind === 'Campaign link')).toBe(true);
    expect(JSON.stringify(links)).not.toContain('RH - Roofing');
    expect(JSON.stringify(links)).not.toContain('M04 smoke rotator');
  });
});
