import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { emptyMetrics, emptyMonthPerformance } from '@/lib/analytics/performance-report';
import { PerformancePanel } from './performance-report-panel';

const metrics = { ...emptyMetrics(), clicks: 4, leads: 2, accepted: 1, sold: 1, payout: 10 };

function panel(showCompany: boolean, breakdown = 'affiliate') {
  return renderToStaticMarkup(
    createElement(PerformancePanel, {
      timezone: 'UTC',
      now: '2026-11-20T10:00:00.000Z',
      showCompany,
      params: { breakdown, company: showCompany ? 'North Desk' : undefined },
      report: {
        ok: true,
        value: {
          timezone: 'UTC',
          currency: 'USD',
          breakdown: breakdown as 'affiliate',
          period_start: null,
          period_end: null,
          range: 'period',
          totals: metrics,
          truncated: false,
          month: emptyMonthPerformance(new Date('2026-11-20T10:00:00.000Z'), 'UTC'),
          filters: {
            campaigns: [],
            affiliates: [{ id: 'aff-1', label: 'Northwind (482910337)' }],
            rotators: [],
            companies: ['North Desk', 'South Desk'],
          },
          groups: [
            { key: 'aff-1', label: 'Northwind (482910337)', detail: 'North Desk', metrics, children: [] },
            { key: 'aff-2', label: 'Southwind', detail: 'South Desk', metrics, children: [] },
          ],
        },
      },
    }),
  );
}

describe('performance affiliate company column', () => {
  it('shows the company under the affiliate and a company filter for an admin', () => {
    const html = panel(true);
    expect(html).toContain('Northwind (482910337)');
    expect(html).toContain('North Desk');
    expect(html).toContain('South Desk');
    expect(html).toContain('name="company"');
    expect(html).toContain('aria-label="Company, North Desk"');
    expect(html).toContain('value="North Desk"');
  });

  it('hides the company line and filter for an employee', () => {
    const html = panel(false);
    expect(html).toContain('Northwind (482910337)');
    expect(html).not.toContain('North Desk');
    expect(html).not.toContain('name="company"');
  });

  it('keeps a selected company when the admin leaves the affiliate breakdown', () => {
    const html = panel(true, 'campaign');
    expect(html).toContain('name="company" value="North Desk"');
    expect(html).not.toContain('aria-label="Company"');
    expect(html).not.toContain('>North Desk<');
  });
});
