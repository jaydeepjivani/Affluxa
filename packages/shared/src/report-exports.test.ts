import { describe, expect, it } from 'vitest';
import {
  assertExportAccess,
  buildCsv,
  DASHBOARD_EXPORT_COLUMNS,
  flattenDashboardTotals,
  SCHEDULED_REPORTS_APPROVED,
} from './report-exports';

describe('M08.6 report exports', () => {
  it('blocks affiliate export of admin reports and cross-affiliate scope', () => {
    const denied = assertExportAccess(
      {
        role: 'affiliate',
        affiliate_id: 'aff-a',
        permission: 'affiliate.dashboard.read',
      },
      'finance',
    );
    expect(denied).toEqual({
      ok: false,
      error: 'Affiliates may only export own aggregate reports.',
    });

    const cross = assertExportAccess(
      {
        role: 'affiliate',
        affiliate_id: 'aff-a',
        permission: 'affiliate.dashboard.read',
      },
      'affiliate_aggregates',
      'aff-b',
    );
    expect(cross).toEqual({ ok: false, error: 'FORBIDDEN' });
  });

  it('allows admin CSV and rejects forbidden PII columns', () => {
    const access = assertExportAccess(
      { role: 'admin', affiliate_id: null, permission: 'reports.export' },
      'admin_dashboard',
    );
    expect(access).toEqual({ ok: true });

    const ok = buildCsv({
      columns: DASHBOARD_EXPORT_COLUMNS,
      rows: flattenDashboardTotals({
        period: 'daily',
        timezone: 'UTC',
        currency: 'USD',
        totals: {
          sent: 1,
          accepted: 1,
          sold: 0,
          filtered: 0,
          payout: 0,
          sell_rate: null,
        },
      }),
      metadata: {
        timezone: 'UTC',
        currency: 'USD',
        period_start: null,
        period_end: null,
        generated_at: '2026-11-17T00:00:00.000Z',
        report_type: 'admin_dashboard',
      },
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.csv).toContain('sent');
      expect(ok.csv).toContain('# report_type=admin_dashboard');
    }

    const blocked = buildCsv({
      columns: [{ key: 'fields', header: 'fields' }],
      rows: [{ fields: { email: 'a@b.c' } }],
    });
    expect(blocked.ok).toBe(false);
  });

  it('does not enable scheduled reports without approval', () => {
    expect(SCHEDULED_REPORTS_APPROVED).toBe(false);
  });

  it('neutralizes CSV formula injection prefixes', () => {
    const csv = buildCsv({
      columns: [{ key: 'label', header: 'label' }],
      rows: [{ label: '=cmd()' }],
    });
    expect(csv.ok).toBe(true);
    if (csv.ok) expect(csv.csv).toContain("'=cmd()");
  });
});
