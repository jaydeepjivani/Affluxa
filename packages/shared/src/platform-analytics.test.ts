import { describe, expect, it } from 'vitest';
import {
  buildAdminDashboard,
  buildAffiliateAggregateReport,
  buildFinanceReport,
  buildRotatorReport,
  buildTrackingReport,
  buildWhatsAppReport,
  sanitizeReportPayload,
} from './platform-analytics';
import type { InvoiceRecord } from './finance';
import type { PostbackLog } from './postbacks';
import type { NotificationLog, NotificationQueueItem } from './whatsapp-queue';

const now = new Date('2026-11-17T12:00:00.000Z');

const leads = [
  {
    affiliate_id: 'aff-a',
    campaign_id: 'camp-1',
    status: 'sold' as const,
    payout: 10,
    currency: 'USD',
    tracking: { landing_page_id: 'lp-1', subid: 's1' },
    source_occurred_at: '2026-11-17T10:00:00.000Z',
    accepted_at: '2026-11-17T10:00:00.000Z',
    sold_at: '2026-11-17T10:05:00.000Z',
    created_at: '2026-11-17T10:00:00.000Z',
  },
  {
    affiliate_id: 'aff-a',
    campaign_id: 'camp-1',
    status: 'accepted' as const,
    payout: 0,
    currency: 'USD',
    tracking: { landing_page_id: 'lp-1', subid: 's1' },
    source_occurred_at: '2026-11-17T11:00:00.000Z',
    accepted_at: '2026-11-17T11:00:00.000Z',
    sold_at: null,
    created_at: '2026-11-17T11:00:00.000Z',
  },
  {
    affiliate_id: 'aff-b',
    campaign_id: 'camp-2',
    status: 'filtered' as const,
    payout: null,
    currency: 'USD',
    tracking: { landing_page_id: 'lp-2' },
    source_occurred_at: '2026-11-17T09:00:00.000Z',
    accepted_at: null,
    sold_at: null,
    created_at: '2026-11-17T09:00:00.000Z',
  },
];

describe('M08.2 admin dashboard aggregates', () => {
  it('reconciles totals to affiliate and campaign breakdowns', () => {
    const dash = buildAdminDashboard({
      period: 'daily',
      timezone: 'UTC',
      leads,
      now,
      rotator: {
        total_clicks: 10,
        total_accepted: 2,
        total_sold: 1,
        fallback_clicks: 1,
      },
    });
    expect(dash.totals.sent).toBe(3);
    expect(dash.totals.accepted).toBe(2);
    expect(dash.totals.sold).toBe(1);
    expect(dash.totals.filtered).toBe(1);
    expect(dash.trends[0]?.filtered).toBe(1);
    expect(dash.totals.payout).toBe(10);
    expect(dash.totals.sell_rate).toBe(0.5);
    expect(dash.reconciles).toBe(true);
    expect(dash.by_affiliate).toHaveLength(2);
    expect(dash.rotator.conversion_rate).toBe(0.2);
  });

  it('rejects payloads with lead PII keys', () => {
    const bad = sanitizeReportPayload({
      sent: 1,
      fields: { email: 'x@y.z' },
    });
    expect(bad.ok).toBe(false);
  });
});

describe('M08.3 affiliate aggregate reporting', () => {
  it('scopes to one affiliate and proves aggregate-only', () => {
    const report = buildAffiliateAggregateReport({
      affiliate_id: 'aff-a',
      period: 'daily',
      timezone: 'UTC',
      leads,
      now,
    });
    expect(report.sent).toBe(2);
    expect(report.sold).toBe(1);
    expect(report.privacy_ok).toBe(true);
    expect(report.reconciles).toBe(true);
    expect(
      JSON.stringify(report).includes('fields') ||
        JSON.stringify(report).includes('email'),
    ).toBe(false);
  });

  it('isolates affiliates and rejects nested PII keys', () => {
    const a = buildAffiliateAggregateReport({
      affiliate_id: 'aff-a',
      period: 'all_time',
      leads,
      now,
    });
    const b = buildAffiliateAggregateReport({
      affiliate_id: 'aff-b',
      period: 'all_time',
      leads,
      now,
    });
    expect(a.sent).toBe(2);
    expect(b.sent).toBe(1);
    expect(a.sent + b.sent).toBe(3);
    expect(
      sanitizeReportPayload({
        sent: 1,
        nested: { fields: { email: 'x' } },
      }).ok,
    ).toBe(false);
  });
});

describe('M08.4 rotator and tracking reports', () => {
  it('reconciles rotator attribution and postback outcomes', () => {
    const rotator = buildRotatorReport({
      rotator_id: 'rot-1',
      business_date: '2026-11-17',
      timezone: 'UTC',
      destinations: [
        {
          id: 'd1',
          label: 'A',
          is_fallback: false,
          weight: 1,
          daily_cap: 5,
        },
        {
          id: 'fb',
          label: 'Fallback',
          is_fallback: true,
          weight: 0,
          daily_cap: null,
        },
      ],
      clicks: [
        { destination_id: 'd1', is_fallback: false, clicks: 8 },
        { destination_id: 'fb', is_fallback: true, clicks: 2 },
      ],
      conversions: [
        { destination_id: 'd1', accepted: 3, sold: 1 },
        { destination_id: 'fb', accepted: 0, sold: 0 },
      ],
    });
    expect(rotator.reconciles).toBe(true);
    expect(rotator.total_accepted).toBe(3);
    expect(rotator.fallback_clicks).toBe(2);

    const logs: PostbackLog[] = [
      {
        id: '1',
        postback_config_id: 'p1',
        affiliate_id: 'aff-a',
        event_id: 'e1',
        event_type: 'lead.sold',
        external_lead_id: null,
        attempt: 1,
        idempotency_key: 'k1',
        request_url_redacted: 'https://example.com',
        request_method: 'GET',
        response_status: 200,
        response_body_redacted: 'ok',
        latency_ms: 10,
        outcome: 'success',
        error_message: null,
        created_at: '2026-11-17T10:00:00.000Z',
      },
      {
        id: '2',
        postback_config_id: 'p1',
        affiliate_id: 'aff-a',
        event_id: 'e2',
        event_type: 'lead.sold',
        external_lead_id: null,
        attempt: 1,
        idempotency_key: 'k2',
        request_url_redacted: 'https://example.com',
        request_method: 'GET',
        response_status: 500,
        response_body_redacted: null,
        latency_ms: 10,
        outcome: 'failed',
        error_message: 'boom',
        created_at: '2026-11-17T11:00:00.000Z',
      },
    ];
    const tracking = buildTrackingReport({
      postbackLogs: logs,
      rotatorAnalytics: rotator,
    });
    expect(tracking.postbacks.success).toBe(1);
    expect(tracking.postbacks.failed).toBe(1);
    expect(tracking.postbacks.success_rate).toBe(0.5);
    expect(tracking.reconciles).toBe(true);
  });
});

describe('M08.5 WhatsApp and finance reports', () => {
  it('reconciles WhatsApp queue delivery counts', () => {
    const queue: NotificationQueueItem[] = [
      {
        id: 'q1',
        integration_id: 'i1',
        lead_id: null,
        external_lead_id: 'x1',
        event_id: 'e1',
        event_type: 'lead.sold',
        status: 'sent',
        delivery_status: 'delivered',
        attempts: 1,
        max_attempts: 5,
        affiliate_id: 'aff-a',
        campaign_id: null,
        template_id: null,
        rule_id: null,
        phone_redacted: '***1234',
        rendered_body_redacted: 'hi',
        provider_message_id: 'm1',
        next_attempt_at: now.toISOString(),
        locked_at: null,
        last_error_redacted: null,
        payload_redacted: {},
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: 'q2',
        integration_id: 'i1',
        lead_id: null,
        external_lead_id: 'x2',
        event_id: 'e2',
        event_type: 'lead.sold',
        status: 'failed',
        delivery_status: 'failed',
        attempts: 3,
        max_attempts: 5,
        affiliate_id: 'aff-a',
        campaign_id: null,
        template_id: null,
        rule_id: null,
        phone_redacted: '***9999',
        rendered_body_redacted: 'hi',
        provider_message_id: null,
        next_attempt_at: now.toISOString(),
        locked_at: null,
        last_error_redacted: 'err',
        payload_redacted: {},
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
    ];
    const logs: NotificationLog[] = [];
    const report = buildWhatsAppReport({ queue, logs });
    expect(report.delivered).toBe(1);
    expect(report.failed).toBe(1);
    expect(report.reconciles).toBe(true);
  });

  it('reconciles finance invoice status sums', () => {
    const invoices: InvoiceRecord[] = [
      {
        id: 'inv1',
        invoice_reference: 'INV-202611-0001',
        affiliate_id: 'aff-a',
        period_start: '2026-11-01',
        period_end: '2026-11-30',
        timezone: 'UTC',
        currency: 'USD',
        amount: 100,
        approved_amount: 100,
        invoice_status: 'approved',
        payment_status: 'paid',
        payment_date: '2026-11-20',
        payment_reference: 'p1',
        notes: null,
        rejection_reason: null,
        has_document: true,
        ledger_event_count: 5,
        generated_by: null,
        reviewed_by: null,
        reviewed_at: null,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: 'inv2',
        invoice_reference: 'INV-202611-0002',
        affiliate_id: 'aff-b',
        period_start: '2026-11-01',
        period_end: '2026-11-30',
        timezone: 'UTC',
        currency: 'USD',
        amount: 50,
        approved_amount: null,
        invoice_status: 'awaiting_upload',
        payment_status: null,
        payment_date: null,
        payment_reference: null,
        notes: null,
        rejection_reason: null,
        has_document: false,
        ledger_event_count: 2,
        generated_by: null,
        reviewed_by: null,
        reviewed_at: null,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
    ];
    const report = buildFinanceReport({ invoices });
    expect(report.invoice_count).toBe(2);
    expect(report.invoice_amount_sum).toBe(150);
    expect(report.paid_count).toBe(1);
    expect(report.paid_amount).toBe(100);
    expect(report.reconciles).toBe(true);
  });
});
