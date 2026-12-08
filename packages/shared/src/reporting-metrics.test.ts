import { describe, expect, it } from 'vitest';
import {
  assertMetricCatalogComplete,
  getMetricDefinition,
  metricFormulasDocumented,
  REPORTING_METRIC_CATALOG,
  REPORTING_METRIC_IDS,
  REPORTING_PERFORMANCE_TARGETS,
} from './reporting-metrics';

describe('M08.1 reporting metric catalog', () => {
  it('documents every metric id with formula and source', () => {
    expect(assertMetricCatalogComplete()).toEqual({ ok: true });
    expect(metricFormulasDocumented()).toBe(true);
    expect(REPORTING_METRIC_CATALOG).toHaveLength(REPORTING_METRIC_IDS.length);
  });

  it('defines sell rate as sold/accepted with affiliate visibility', () => {
    const sell = getMetricDefinition('sell_rate');
    expect(sell?.formula).toMatch(/sold \/ sent/i);
    expect(sell?.formula).toMatch(/sold \/ accepted/i);
    expect(sell?.affiliate_visible).toBe(true);
    expect(sell?.timezone_aware).toBe(true);
    expect(getMetricDefinition('leads_filtered')?.formula).toMatch(/not accepted and not sold/i);
  });

  it('keeps rotator caps admin-only and accepted-based', () => {
    const caps = getMetricDefinition('rotator_accepted');
    expect(caps?.affiliate_visible).toBe(false);
    expect(caps?.formula.toLowerCase()).toContain('accepted');
    expect(caps?.dedupe.toLowerCase()).toContain('once');
  });

  it('documents performance targets', () => {
    expect(REPORTING_PERFORMANCE_TARGETS.admin_dashboard_p95_ms).toBeGreaterThan(
      0,
    );
    expect(REPORTING_PERFORMANCE_TARGETS.export_rows_soft_limit).toBe(50_000);
  });
});
