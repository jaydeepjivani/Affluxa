import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AffiliateDashboardAggregates } from '@affluxa/shared';
import { PortalDashboardScreen } from './page';

const CMP = '22222222-2222-4222-8222-222222222222';

const aggregates = (over: Partial<AffiliateDashboardAggregates> = {}): AffiliateDashboardAggregates => ({
  affiliate_id: '11111111-1111-4111-8111-111111111111',
  period: 'weekly',
  timezone: 'Europe/Amsterdam',
  period_start: '2026-11-16',
  period_end: '2026-11-20',
  clicks: 140,
  sent: 100,
  accepted: 60,
  sold: 30,
  filtered: 20,
  payout: 1050,
  currency: 'EUR',
  sell_rate: 0.5,
  by_campaign: [{ key: CMP, label: CMP, clicks: 140, sent: 100, accepted: 60, sold: 30, filtered: 20, payout: 1050 }],
  by_landing_page: [{ key: 'unknown', label: 'unknown', clicks: 140, sent: 100, accepted: 60, sold: 30, filtered: 20, payout: 1050 }],
  by_sub_source: [{ key: 'fb', label: 'fb', clicks: 140, sent: 100, accepted: 60, sold: 30, filtered: 20, payout: 1050 }],
  ...over,
});

type Props = Parameters<typeof PortalDashboardScreen>[0];
const render = (over: Partial<Props> = {}) =>
  renderToStaticMarkup(
    createElement(PortalDashboardScreen, {
      user: { name: 'Sam de Vries' },
      company: { name: 'Northwind Media', detail: '1 active campaign · EUR' },
      brand: 'Affluxa',
      greeting: 'Good morning, Sam',
      timezone: 'Europe/Amsterdam',
      period: 'weekly',
      by: 'campaign',
      result: { ok: true, value: aggregates() },
      campaignNames: { [CMP]: 'Solar NL' },
      ...over,
    }),
  );

describe('portal dashboard', () => {
  it('renders copy, payout hero, KPIs, funnel, named breakdown and period links', () => {
    const html = render();
    expect(html).toContain('Dashboard');
    expect(html).toContain('Aggregate performance only — individual leads and customer fields are never shown.');
    expect(html).toContain('Good morning, Sam');
    expect(html).toContain('Northwind Media');
    expect(html).toContain('Payout · this week');
    expect(html).toContain('140 visits');
    expect(html).toContain('€1,050.00');
    expect(html).toContain('Visits');
    expect(html).toContain('60.0% of sent');
    expect(html).toContain('Sell rate 50.0%');
    expect(html).toContain('Where your leads ended up');
    expect(html).toContain('Solar NL');
    expect(html).toContain('Sell rate = sold ÷ accepted. Filtered leads are never paid.');
    expect(html).toContain('href="/portal/dashboard?period=monthly"');
    expect(html).toContain('href="/portal/dashboard?period=weekly&amp;by=sub_source"');
    expect(html).toContain('Nov 16 – Nov 20 · Europe/Amsterdam · EUR');
    expect(html).not.toMatch(/\/leads|customer_|phone/i);
  });

  it('switches breakdowns', () => {
    const landing = render({
      by: 'landing_page',
      result: {
        ok: true,
        value: aggregates({
          by_landing_page: [
            {
              key: 'https://www.americahomequotes.com/v3-windows-quote',
              label: 'https://www.americahomequotes.com/v3-windows-quote',
              clicks: 90,
              sent: 80,
              accepted: 40,
              sold: 20,
              filtered: 10,
              payout: 700,
            },
            { key: 'unknown', label: 'unknown', clicks: 50, sent: 20, accepted: 20, sold: 10, filtered: 10, payout: 350 },
          ],
        }),
      },
    });
    expect(landing).toContain('https://www.americahomequotes.com/v3-windows-quote');
    expect(landing).not.toContain('v3-win...');
    expect(landing).toContain('No landing page');
    expect(landing).not.toContain('Group by sub ID');

    const subs = render({ by: 'sub_source' });
    expect(subs).toContain('>fb<');
    expect(subs).toContain('aria-label="Group by sub ID"');
    expect(subs).toContain('href="/portal/dashboard?period=weekly&amp;by=sub_source&amp;sub=subid1"');
    expect(subs).toContain('href="/portal/dashboard?period=weekly&amp;by=sub_source&amp;sub=subid3"');
    expect(subs).toContain('aria-current="true">subid2');
    expect(subs).toContain('>subid2<');
  });

  it('shows the empty and error states', () => {
    const empty = render({
      result: {
        ok: true,
        value: aggregates({ clicks: 0, sent: 0, accepted: 0, sold: 0, filtered: 0, payout: 0, sell_rate: null, by_campaign: [], by_landing_page: [], by_sub_source: [] }),
      },
    });
    expect(empty).toContain('No activity in this period yet.');
    expect(empty).toContain('href="/portal/links"');
    expect(empty).not.toContain('Where your leads ended up');

    const visitsOnly = render({
      result: {
        ok: true,
        value: aggregates({
          clicks: 6,
          sent: 0,
          accepted: 0,
          sold: 0,
          filtered: 0,
          payout: 0,
          sell_rate: null,
          by_campaign: [{ key: CMP, label: CMP, clicks: 6, sent: 0, accepted: 0, sold: 0, filtered: 0, payout: 0 }],
          by_landing_page: [],
          by_sub_source: [],
        }),
      },
    });
    expect(visitsOnly).toContain('6 visits');
    expect(visitsOnly).toContain('Solar NL');
    expect(visitsOnly).toContain('Leads show here once they come in from your traffic.');
    expect(visitsOnly).not.toContain('No activity in this period yet.');
    expect(visitsOnly).not.toContain('Where your leads ended up');

    const error = render({ result: { ok: false, error: 'Aggregate payload must not include &#x27;leads&#x27;.', status: 500 } });
    expect(error).toContain('We couldn&#x27;t load your numbers');
    expect(error).toContain('role="alert"');
    expect(error).toContain('Retry');
  });

  it('renders quick cards only when granted, with their error and empty states', () => {
    expect(render()).not.toContain('Latest invoice');
    const html = render({
      links: { ok: true, value: [{ key: 'c', name: 'Solar NL', kind: 'Campaign link', url: 'https://go.example.com/t/x?click_id=clk_1' }] },
      postbacks: {
        ok: true,
        value: { endpoints: 2, active: 1, attempts: 4, delivered: 3, failed: 1, rate: 0.75, lastFailureAt: '2026-11-19T10:00:00Z', lastFailureStatus: 503, days: 7 },
      },
      invoice: {
        ok: true,
        value: {
          id: 'inv-1',
          invoice_reference: 'INV-2026-10-1041',
          period_start: '2026-10-01',
          period_end: '2026-10-31',
          currency: 'EUR',
          amount: 4812.5,
          approved_amount: null,
          invoice_status: 'paid',
          payment_date: '2026-11-14',
        },
      },
    });
    expect(html).toContain('Your links');
    expect(html).toContain('https://go.example.com/t/x?click_id=clk_1');
    expect(html).toContain('75.0%');
    expect(html).toContain('1 of 2 endpoints active');
    expect(html).toContain('1 failed attempt');
    expect(html).toContain('HTTP 503 on Nov 19');
    expect(html).toContain('INV-2026-10-1041');
    expect(html).toContain('Oct 1 – Oct 31');
    expect(html).toContain('€4,812.50');
    expect(html).toContain('Paid Nov 14');

    const failing = render({ links: { ok: false }, postbacks: { ok: false }, invoice: { ok: true, value: null } });
    expect(failing).toContain('Couldn&#x27;t load your links right now.');
    expect(failing).toContain('Couldn&#x27;t load postback health right now.');
    expect(failing).toContain('No invoices yet.');
  });
});
