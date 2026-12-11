import { describe, expect, it } from 'vitest';
import {
  affiliateIdsForCompany,
  aggregatePerformance,
  companyFilterOptions,
  aggregatePerformanceByDate,
  alignPerformanceRows,
  databaseEntityIds,
  dateTimeLocalInZone,
  entityLabel,
  entityLookupKeys,
  filterPerformanceGroups,
  indexEntities,
  NO_FILTER_REASON,
  performanceRowsOnHost,
  reasonRows,
  rowMatchesPerformanceSelection,
  sellRate,
  stripLandingUrl,
  withAffiliateCompanies,
  type PerformanceClick,
  type PerformanceLead,
} from './performance-report';

const click = (over: Partial<PerformanceClick> = {}): PerformanceClick => ({
  click_id: 'clk-1',
  campaign_id: 'cmp-1',
  affiliate_id: 'aff-1',
  rotator_id: 'rot-1',
  destination_id: 'dest-1',
  landing_page_id: null,
  redirect_url: null,
  subid1: 'one',
  subid2: 'fb',
  subid3: 'three',
  created_at: '2026-11-20T10:00:00.000Z',
  ...over,
});

const lead = (over: Partial<PerformanceLead> = {}): PerformanceLead => ({
  campaign_id: 'cmp-1',
  affiliate_id: 'aff-1',
  rotator_id: 'rot-1',
  destination_id: 'dest-1',
  subid1: 'one',
  subid2: 'fb',
  subid3: 'three',
  click_id: 'clk-1',
  landing_page_id: null,
  lp_url: 'https://offer.example/lp?click=1&subid=fb',
  status: 'sold',
  payout: 12.5,
  filter_reason: null,
  occurred_at: '2026-11-20T10:05:00.000Z',
  ...over,
});

const names = {
  campaigns: new Map([['cmp-1', 'Solar NL (109284756)']]),
  affiliates: new Map([['aff-1', 'Northwind (482910337)']]),
  rotators: new Map([['rot-1', 'Roof rotator (111111111)']]),
  destinations: new Map([['dest-1', 'Offer A (222222222)']]),
};

describe('performance breakdowns', () => {
  it('strips query parameters and keeps a /#/ path', () => {
    expect(stripLandingUrl('https://offer.example/lp?click=1&subid=a#form')).toBe('https://offer.example/lp');
    expect(stripLandingUrl('https://offer.example/#/landing?x=1')).toBe('https://offer.example/#/landing');
    expect(stripLandingUrl('https://offer.example/app#/lp?utm=1')).toBe('https://offer.example/app#/lp');
    expect(stripLandingUrl('/lp?x=1')).toBe('/lp');
    expect(entityLabel('Roof rotator', '482910337')).toBe('Roof rotator (482910337)');
    expect(entityLabel('Roof rotator', '012345678')).toBe('Roof rotator');
    expect(dateTimeLocalInZone('2026-11-20T10:30:00.000Z', 'UTC')).toBe('2026-11-20T10:30');
  });

  it('groups visits, sent, accepted, filtered, sold and payout by campaign', () => {
    const report = aggregatePerformance({
      breakdown: 'campaign',
      names,
      clicks: [click(), click({ click_id: 'clk-2' })],
      leads: [
        lead(),
        lead({ status: 'accepted', payout: null, click_id: 'clk-2' }),
        lead({ status: 'filtered', payout: 0, click_id: null, filter_reason: 'region_blocked' }),
        lead({ status: 'rejected', payout: null, campaign_id: 'cmp-2', click_id: null }),
        lead({ status: 'created', payout: null, campaign_id: 'cmp-2', click_id: null, filter_reason: '  ' }),
      ],
    });
    const solar = report.groups.find((group) => group.label === 'Solar NL (109284756)');
    expect(solar?.metrics).toEqual({
      clicks: 2,
      leads: 3,
      accepted: 2,
      filtered: 1,
      sold: 1,
      payout: 12.5,
      reasons: { region_blocked: 1 },
    });
    expect(sellRate(solar!.metrics)).toBeCloseTo(1 / 3);
    const other = report.groups.find((group) => group.key === 'cmp-2');
    expect(other?.metrics.filtered).toBe(2);
    expect(other?.metrics.sold).toBe(0);
    expect(other?.metrics.reasons).toEqual({ [NO_FILTER_REASON]: 2 });
    expect(report.totals).toMatchObject({ clicks: 2, leads: 5, accepted: 2, filtered: 3, sold: 1, payout: 12.5 });
    expect(sellRate(report.totals)).toBeCloseTo(0.2);
    expect(sellRate({ sold: 1, leads: 0 })).toBeNull();
    expect(reasonRows(report.totals.reasons)).toEqual([
      { reason: NO_FILTER_REASON, count: 2 },
      { reason: 'region_blocked', count: 1 },
    ]);
  });

  it('folds a public-code rotator and destination into the click row', () => {
    const indexes = {
      campaigns: indexEntities([]),
      affiliates: indexEntities([]),
      rotators: indexEntities([{ id: 'rot-1', code: '111111111' }]),
      destinations: indexEntities([{ id: 'dest-1', code: '222222222' }]),
    };
    const fromClick = alignPerformanceRows(
      [click()],
      [lead({ rotator_id: '111111111', destination_id: '222222222' })],
      indexes,
    );
    const report = aggregatePerformance({ breakdown: 'rotator', names, clicks: fromClick.clicks, leads: fromClick.leads });
    expect(report.groups).toHaveLength(1);
    expect(report.groups[0]?.label).toBe('Roof rotator (111111111)');
    expect(report.groups[0]?.metrics).toMatchObject({ clicks: 1, leads: 1, accepted: 1, payout: 12.5 });
    expect(report.groups[0]?.children).toHaveLength(1);

    const fromCode = alignPerformanceRows(
      [click()],
      [lead({ click_id: null, rotator_id: '111111111', destination_id: '222222222' })],
      indexes,
    );
    const coded = aggregatePerformance({ breakdown: 'rotator', names, clicks: fromCode.clicks, leads: fromCode.leads });
    expect(coded.groups).toHaveLength(1);
    expect(coded.groups[0]?.metrics).toMatchObject({ clicks: 1, leads: 1, accepted: 1 });
    expect(coded.groups[0]?.children[0]?.key).toBe('dest-1');
  });

  it('keeps an employee on their affiliates for every breakdown', () => {
    const allowed = new Set(['aff-1']);
    expect(rowMatchesPerformanceSelection(lead(), { allowedAffiliateIds: allowed })).toBe(true);
    expect(rowMatchesPerformanceSelection(lead({ affiliate_id: 'aff-2' }), { allowedAffiliateIds: allowed })).toBe(false);
    expect(rowMatchesPerformanceSelection(click(), { destinationId: 'dest-1', campaignId: 'cmp-1' })).toBe(true);
    expect(rowMatchesPerformanceSelection(click(), { destinationId: 'dest-9' })).toBe(false);
  });

  it('limits an employee report to campaigns on the host they opened', () => {
    const onHost = new Set(['cmp-1']);
    expect(performanceRowsOnHost([click(), click({ click_id: 'clk-2', campaign_id: 'cmp-2' }), click({ click_id: 'clk-3', campaign_id: null })], onHost).map((row) => row.click_id)).toEqual(['clk-1', 'clk-3']);
    expect(performanceRowsOnHost([lead({ campaign_id: 'cmp-2' })], onHost)).toEqual([]);
    expect(performanceRowsOnHost([click({ campaign_id: 'cmp-2' })], null)).toHaveLength(1);
  });

  it('drops public codes before a uuid affiliate filter', () => {
    const affiliateId = '11111111-1111-4111-8111-111111111111';
    const index = indexEntities([{ id: affiliateId, code: '482910337' }]);
    const keys = entityLookupKeys([affiliateId], index);
    expect(keys).toEqual(expect.arrayContaining([affiliateId, '482910337']));
    expect(databaseEntityIds(keys)).toEqual([affiliateId]);
    expect(databaseEntityIds(['482910337'])).toEqual([]);
  });

  it('nests destination rows under the rotator and names both', () => {
    const report = aggregatePerformance({
      breakdown: 'rotator',
      names,
      clicks: [click(), click({ click_id: 'clk-2', destination_id: 'dest-2' })],
      leads: [lead(), lead({ status: 'filtered', destination_id: 'dest-2', payout: 3, click_id: 'clk-2' })],
    });
    expect(report.groups).toHaveLength(1);
    expect(report.groups[0]?.label).toBe('Roof rotator (111111111)');
    expect(report.groups[0]?.metrics).toMatchObject({ clicks: 2, leads: 2, accepted: 1, filtered: 1, sold: 1, payout: 15.5 });
    expect(report.groups[0]?.children.map((child) => child.label).sort()).toEqual(['Offer A (222222222)', 'dest-2']);
    expect(report.groups[0]?.children.find((child) => child.label === 'Offer A (222222222)')?.metrics.accepted).toBe(1);
  });

  it('groups subids and landing URLs without query strings', () => {
    const bySubid = aggregatePerformance({
      breakdown: 'subid',
      clicks: [click(), click({ click_id: 'clk-2', subid2: null })],
      leads: [lead(), lead({ subid2: '  ', status: 'rejected', payout: null, click_id: null })],
    });
    expect(bySubid.groups.map((group) => group.label)).toEqual(['fb', '—']);
    const bySubid1 = aggregatePerformance({
      breakdown: 'subid',
      subidField: 'subid1',
      clicks: [click()],
      leads: [lead()],
    });
    expect(bySubid1.groups.map((group) => group.label)).toEqual(['one']);

    const byUrl = aggregatePerformance({
      breakdown: 'lp_url',
      clicks: [click(), click({ click_id: 'clk-orphan' })],
      leads: [
        lead(),
        lead({
          lp_url: 'https://offer.example/lp?other=1',
          click_id: 'clk-1',
          status: 'accepted',
          payout: 1,
        }),
      ],
    });
    const page = byUrl.groups.find((group) => group.label === 'https://offer.example/lp');
    expect(page?.metrics.leads).toBe(2);
    expect(page?.metrics.clicks).toBe(1);
    expect(byUrl.groups.find((group) => group.label === '—')?.metrics.clicks).toBe(1);
  });

  it('shows the landing page URL without a query string and keeps a /#/ path', () => {
    const landing = {
      destinationPages: new Map([['dest-1', 'lp-1']]),
      pageUrls: new Map([['lp-1', 'https://offer.example/app#/lp']]),
      urlPages: new Map([['https://offer.example/app#/lp', 'lp-1']]),
    };
    const report = aggregatePerformance({
      breakdown: 'lp_url',
      landing,
      clicks: [
        click({ landing_page_id: 'lp-1' }),
        click({ click_id: 'clk-via-dest', landing_page_id: null, destination_id: 'dest-1' }),
        click({ click_id: 'clk-orphan', landing_page_id: null, destination_id: 'dest-missing' }),
      ],
      leads: [lead({ lp_url: 'https://offer.example/app#/lp?utm=1', landing_page_id: null })],
    });
    const page = report.groups.find((group) => group.label === 'https://offer.example/app#/lp');
    expect(page?.metrics).toMatchObject({ clicks: 2, leads: 1, sold: 1 });
    expect(report.groups.find((group) => group.label === '—')?.metrics.clicks).toBe(1);

    const hashed = aggregatePerformance({
      breakdown: 'lp_url',
      clicks: [],
      leads: [lead({ click_id: null, lp_url: 'https://offer.example/#/landing?x=1' })],
    });
    expect(hashed.groups[0]?.label).toBe('https://offer.example/#/landing');

    const fromCode = alignPerformanceRows(
      [click({ landing_page_id: null })],
      [lead({ click_id: null, lp_url: null, landing_page_id: '333333333' })],
      {
        campaigns: indexEntities([]),
        affiliates: indexEntities([]),
        rotators: indexEntities([]),
        destinations: indexEntities([]),
        landingPages: indexEntities([{ id: 'lp-1', code: '333333333' }]),
      },
    );
    const coded = aggregatePerformance({ breakdown: 'lp_url', landing, clicks: fromCode.clicks, leads: fromCode.leads });
    expect(coded.groups.find((group) => group.label === 'https://offer.example/app#/lp')?.metrics).toMatchObject({ clicks: 1, leads: 1 });
  });

  it('uses the click redirect URL and ignores a landing page name', () => {
    const landing = {
      destinationPages: new Map([['dest-1', 'lp-1']]),
      pageUrls: new Map([['lp-1', 'https://offer.example/plain']]),
      urlPages: new Map([['https://offer.example/plain', 'lp-1']]),
    };
    const report = aggregatePerformance({
      breakdown: 'lp_url',
      landing,
      clicks: [
        click({
          landing_page_id: 'lp-1',
          redirect_url: 'https://offer.example/app#/lp?utm=1&click=9',
        }),
      ],
      leads: [lead({ lp_url: 'Roof page (333333333)', landing_page_id: 'lp-1' })],
    });
    expect(report.groups).toHaveLength(1);
    expect(report.groups[0]?.label).toBe('https://offer.example/app#/lp');
    expect(report.groups[0]?.metrics).toMatchObject({ clicks: 1, leads: 1 });

    const namedOnly = aggregatePerformance({
      breakdown: 'lp_url',
      clicks: [],
      leads: [lead({ click_id: null, lp_url: 'Roof page' })],
    });
    expect(namedOnly.groups[0]?.label).toBe('—');
  });

  it('lists every day of the current month and keeps a lead on its calendar day', () => {
    const now = new Date('2026-11-20T10:00:00.000Z');
    const month = aggregatePerformanceByDate({
      now,
      timeZone: 'UTC',
      clicks: [click({ created_at: '2026-11-02T01:00:00.000Z' }), click({ click_id: 'clk-2', created_at: '2026-12-01T00:00:00.000Z' })],
      leads: [lead({ occurred_at: '2026-11-02T18:00:00.000Z' }), lead({ status: 'filtered', payout: 0, occurred_at: '2026-11-20T00:30:00.000Z', click_id: null })],
    });
    expect(month.label).toBe('November 2026');
    expect(month.days).toHaveLength(30);
    expect(month.days[0]).toMatchObject({ date: '2026-11-01', label: '1 Nov', metrics: { clicks: 0, leads: 0 } });
    expect(month.days[1]?.metrics).toMatchObject({ clicks: 1, leads: 1, accepted: 1, payout: 12.5 });
    expect(month.days[19]?.metrics).toMatchObject({ clicks: 0, leads: 1, filtered: 1, sold: 0 });
    expect(month.days.find((day) => day.metrics.clicks === 1)?.date).toBe('2026-11-02');
    expect(month.totals).toMatchObject({ clicks: 1, leads: 2, accepted: 1, filtered: 1, sold: 1 });
  });

  it('searches group and destination names', () => {
    const report = aggregatePerformance({
      breakdown: 'rotator',
      names,
      clicks: [click(), click({ click_id: 'clk-2', destination_id: 'dest-2' }), click({ click_id: 'clk-3', rotator_id: 'rot-2', destination_id: 'dest-9' })],
      leads: [lead()],
    });
    const byDestination = filterPerformanceGroups(report.groups, 'offer');
    expect(byDestination).toHaveLength(1);
    expect(byDestination[0]?.children).toHaveLength(1);
    expect(byDestination[0]?.metrics.clicks).toBe(1);
    expect(filterPerformanceGroups(report.groups, 'roof')[0]?.children).toHaveLength(2);
    expect(filterPerformanceGroups(report.groups, 'missing')).toEqual([]);
  });

  it('keeps one company of affiliates and names that company under the row', () => {
    const companies = new Map([
      ['aff-1', 'North Desk'],
      ['aff-2', 'North Desk'],
      ['aff-3', 'South Desk'],
    ]);
    expect(companyFilterOptions(companies)).toEqual(['North Desk', 'South Desk']);
    const north = affiliateIdsForCompany('North Desk', companies);
    expect(north).toEqual(new Set(['aff-1', 'aff-2']));
    expect(affiliateIdsForCompany('  ', companies)).toBeNull();
    expect(affiliateIdsForCompany('Missing Desk', companies)).toEqual(new Set());
    expect(rowMatchesPerformanceSelection(lead(), { allowedAffiliateIds: north })).toBe(true);
    expect(rowMatchesPerformanceSelection(lead({ affiliate_id: 'aff-3' }), { allowedAffiliateIds: north })).toBe(false);
    expect(rowMatchesPerformanceSelection(lead({ affiliate_id: null }), { allowedAffiliateIds: north })).toBe(false);

    const report = aggregatePerformance({
      breakdown: 'affiliate',
      names: {
        ...names,
        affiliates: new Map([
          ['aff-1', 'Northwind (482910337)'],
          ['aff-3', 'Southwind'],
        ]),
      },
      clicks: [click(), click({ click_id: 'clk-2', affiliate_id: 'aff-3' })],
      leads: [lead(), lead({ affiliate_id: null, click_id: null })],
    });
    const labeled = withAffiliateCompanies(report.groups, companies);
    expect(labeled.find((group) => group.key === 'aff-1')).toMatchObject({ label: 'Northwind (482910337)', detail: 'North Desk' });
    expect(labeled.find((group) => group.key === 'aff-3')?.detail).toBe('South Desk');
    expect(labeled.find((group) => group.key === '')?.detail).toBeUndefined();
    expect(filterPerformanceGroups(labeled, 'south desk').map((group) => group.key)).toEqual(['aff-3']);
  });
});
