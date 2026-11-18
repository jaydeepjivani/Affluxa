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
import { getRotatorMemoryStore } from '@affluxa/shared';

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
