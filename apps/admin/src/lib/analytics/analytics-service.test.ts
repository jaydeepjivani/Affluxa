import { beforeEach, describe, expect, it } from 'vitest';
import {
  exportReportCsv,
  getAdminDashboardSummary,
  getAffiliateReport,
  getFinanceAnalyticsReport,
  getTrackingAnalyticsReport,
  getWhatsAppAnalyticsReport,
  listMetricCatalog,
} from './analytics-service';
import { resetRuntimeIntegrationStoreForTests } from '@/lib/integration/runtime-store';
import { resetFinanceRuntimeStoreForTests } from '@/lib/finance/runtime-store';
import { resetWhatsAppRuntimeStore } from '@/lib/whatsapp/runtime-store';
import { businessDateForTimezone, getRotatorMemoryStore, type RotatorClickRecord } from '@affluxa/shared';

describe('M08 analytics service', () => {
  beforeEach(() => {
    resetRuntimeIntegrationStoreForTests();
    resetFinanceRuntimeStoreForTests();
    resetWhatsAppRuntimeStore();
    getRotatorMemoryStore().reset();
  });

  it('exposes complete metric catalog', () => {
    const catalog = listMetricCatalog();
    expect(catalog.value.metrics.length).toBeGreaterThan(10);
    expect(catalog.value.scheduled_reports_approved).toBe(false);
  });

  it('builds admin dashboard that reconciles empty sources', async () => {
    const result = await getAdminDashboardSummary({ period: 'daily' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.reconciles).toBe(true);
    expect(result.value.totals.sent).toBe(0);
  });

  it('counts rotator clicks from this period instead of an empty memory rollup', async () => {
    const today = businessDateForTimezone(new Date().toISOString(), 'UTC');
    const click: RotatorClickRecord = {
      id: 'click-1',
      click_id: 'clk-1',
      rotator_id: 'rot-1',
      destination_id: 'dest-1',
      landing_page_id: 'lp-1',
      campaign_id: 'cmp-1',
      affiliate_id: null,
      is_fallback: false,
      redirect_url: 'https://example.test',
      business_date: today,
      subid: null,
      subid1: null,
      subid2: null,
      subid3: null,
      source: null,
      user_agent: null,
      created_at: new Date().toISOString(),
    };
    getRotatorMemoryStore().clicks.push(click);

    const todayResult = await getAdminDashboardSummary({ period: 'daily', timezone: 'UTC' });
    expect(todayResult.ok).toBe(true);
    if (!todayResult.ok) return;
    expect(todayResult.value.rotator.total_clicks).toBe(1);

    getRotatorMemoryStore().clicks[0]!.created_at = '2020-01-01T00:00:00.000Z';
    const stale = await getAdminDashboardSummary({ period: 'daily', timezone: 'UTC' });
    expect(stale.ok).toBe(true);
    if (!stale.ok) return;
    expect(stale.value.rotator.total_clicks).toBe(0);

    const allTime = await getAdminDashboardSummary({ period: 'all_time', timezone: 'UTC' });
    expect(allTime.ok).toBe(true);
    if (!allTime.ok) return;
    expect(allTime.value.rotator.total_clicks).toBe(1);
  });

  it('scopes affiliate report and blocks export privilege escalation', async () => {
    const report = await getAffiliateReport({
      affiliate_id: 'aff-a',
      period: 'all_time',
    });
    expect(report.ok).toBe(true);

    const denied = await exportReportCsv({
      report_type: 'finance',
      role: 'affiliate',
      affiliate_id: 'aff-a',
    });
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.status).toBe(403);

    const allowed = await exportReportCsv({
      report_type: 'admin_dashboard',
      role: 'admin',
      affiliate_id: null,
      period: 'daily',
    });
    expect(allowed.ok).toBe(true);
    if (allowed.ok) {
      expect(allowed.value.csv).toContain('sent');
      expect(allowed.value.filename).toContain('admin-dashboard');
    }
  });

  it('builds tracking, whatsapp and finance reports', async () => {
    const tracking = await getTrackingAnalyticsReport({});
    expect(tracking.ok).toBe(true);
    const wa = await getWhatsAppAnalyticsReport();
    expect(wa.ok).toBe(true);
    if (wa.ok) expect(wa.value.reconciles).toBe(true);
    const finance = await getFinanceAnalyticsReport();
    expect(finance.ok).toBe(true);
    if (finance.ok) expect(finance.value.reconciles).toBe(true);
  });
});
