import { beforeEach, describe, expect, it } from 'vitest';
import {
  exportReportCsv,
  getAdminDashboardSummary,
  getAffiliateReport,
  getFinanceAnalyticsReport,
  getTrackingAnalyticsReport,
  getPerformanceReport,
  getWhatsAppAnalyticsReport,
  listMetricCatalog,
} from './analytics-service';
import { resetRuntimeIntegrationStoreForTests, getRuntimeIntegrationStore } from '@/lib/integration/runtime-store';
import { resetFinanceRuntimeStoreForTests } from '@/lib/finance/runtime-store';
import { resetWhatsAppRuntimeStore } from '@/lib/whatsapp/runtime-store';
import { getPostbackLogs, resetLeadRuntimeStoresForTests } from '@/lib/leads/lead-runtime-store';
import { businessDateForTimezone, getRotatorMemoryStore, type PostbackLog, type RotatorClickRecord } from '@affluxa/shared';

describe('M08 analytics service', () => {
  beforeEach(() => {
    resetRuntimeIntegrationStoreForTests();
    resetFinanceRuntimeStoreForTests();
    resetWhatsAppRuntimeStore();
    getRotatorMemoryStore().reset();
    resetLeadRuntimeStoresForTests();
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

  it('counts fired postbacks that were only written to the log store', async () => {
    const now = new Date().toISOString();
    const base = (outcome: PostbackLog['outcome'], id: string): PostbackLog => ({
      id,
      postback_config_id: 'cfg-1',
      affiliate_id: 'aff-1',
      event_id: id,
      event_type: 'lead.sold',
      external_lead_id: 'LEAD-1',
      attempt: 1,
      idempotency_key: id,
      request_url_redacted: 'https://partner.example/postback',
      request_method: 'GET',
      response_status: outcome === 'success' ? 200 : 500,
      response_body_redacted: null,
      latency_ms: 20,
      outcome,
      error_message: null,
      created_at: now,
    });
    getPostbackLogs().push(base('success', 'log-ok'), base('failed', 'log-bad'), base('skipped', 'log-skip'));
    getPostbackLogs().push({ ...base('success', 'log-old'), created_at: '2020-01-01T00:00:00.000Z' });

    const today = await getTrackingAnalyticsReport({ period: 'daily', timezone: 'UTC' });
    expect(today.ok).toBe(true);
    if (!today.ok) return;
    expect(today.value.postbacks.success).toBe(1);
    expect(today.value.postbacks.failed).toBe(1);
    expect(today.value.postbacks.skipped).toBe(1);
    expect(today.value.postbacks.success_rate).toBe(0.5);

    const allTime = await getTrackingAnalyticsReport({ period: 'all_time', timezone: 'UTC' });
    expect(allTime.ok && allTime.value.postbacks.success).toBe(2);
  });

  it('breaks performance down by rotator name and destination', async () => {
    const now = new Date().toISOString();
    getRotatorMemoryStore().rotators.set('rot-1', {
      id: 'rot-1',
      name: 'Roof rotator',
      slug: 'roof',
      status: 'active',
      timezone: 'UTC',
      notes: '',
      short_code: '111111111',
      created_at: now,
      updated_at: now,
    });
    getRotatorMemoryStore().destinations.set('dest-1', {
      id: 'dest-1',
      rotator_id: 'rot-1',
      landing_page_id: 'lp-1',
      label: 'Offer A',
      short_code: '222222222',
      weight: 1,
      daily_cap: null,
      status: 'active',
      is_fallback: false,
      current_weight: 0,
      sort_order: 0,
      destination_url: 'https://offer.example/lp',
      created_at: now,
      updated_at: now,
    });
    getRotatorMemoryStore().clicks.push({
      id: 'click-row',
      click_id: 'clk-1',
      rotator_id: 'rot-1',
      destination_id: 'dest-1',
      landing_page_id: 'lp-1',
      campaign_id: 'cmp-1',
      affiliate_id: 'aff-1',
      is_fallback: false,
      redirect_url: 'https://offer.example/lp',
      business_date: businessDateForTimezone(now, 'UTC'),
      subid: 'fb',
      subid1: null,
      subid2: null,
      subid3: null,
      source: null,
      user_agent: null,
      created_at: now,
    });
    getRuntimeIntegrationStore().leads.set('int-1:LEAD-1', {
      id: 'lead-1',
      integration_id: 'int-1',
      external_lead_id: 'LEAD-1',
      campaign_external_id: null,
      affiliate_external_id: null,
      campaign_id: 'cmp-1',
      affiliate_id: 'aff-1',
      status: 'sold',
      region: null,
      country: null,
      payout: 40,
      currency: 'USD',
      filter_reason: null,
      tracking: { click_id: 'clk-1', rotator_id: '111111111', destination_id: '222222222', subid: 'fb' },
      fields: { lp_url: 'https://offer.example/lp?utm=1' },
      metadata: {},
      source_occurred_at: now,
      accepted_at: now,
      sold_at: now,
      last_event_id: null,
      last_event_occurred_at: null,
      created_at: now,
      updated_at: now,
    });

    const report = await getPerformanceReport({ period: 'all_time', timezone: 'UTC', breakdown: 'rotator', now });
    expect(report.ok).toBe(true);
    if (!report.ok) return;
    expect(report.value.groups[0]?.label).toBe('Roof rotator (111111111)');
    const today = report.value.month.days.find((day) => day.metrics.clicks > 0);
    expect(today?.metrics).toMatchObject({ clicks: 1, leads: 1, accepted: 1, payout: 40 });
    expect(report.value.month.days.length).toBeGreaterThanOrEqual(28);
    expect(report.value.groups[0]?.children[0]?.label).toBe('Offer A (222222222)');
    expect(report.value.groups).toHaveLength(1);
    expect(report.value.totals).toMatchObject({ clicks: 1, leads: 1, accepted: 1, payout: 40 });

    const byUrl = await getPerformanceReport({ period: 'all_time', timezone: 'UTC', breakdown: 'lp_url' });
    expect(byUrl.ok && byUrl.value.groups[0]?.label).toBe('https://offer.example/lp');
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
