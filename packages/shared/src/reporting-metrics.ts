/**
 * M08.1 — Canonical metric catalog: formulas, sources, timezone/currency/dedupe.
 * UI copy lives in docs/05_UI_METRICS.md; this module is the machine-readable source of truth.
 */

import {
  AFFILIATE_METRIC_PERIODS,
  computeSellRate,
  type AffiliateMetricPeriod,
} from './affiliate-metrics';
import { conversionRate } from './rotator-analytics';

export const REPORTING_METRIC_IDS = [
  'leads_sent',
  'leads_accepted',
  'leads_sold',
  'leads_filtered',
  'payout',
  'sell_rate',
  'rotator_clicks',
  'tracking_domain_clicks',
  'rotator_accepted',
  'rotator_sold',
  'rotator_fallback_clicks',
  'rotator_conversion_rate',
  'rotator_caps_remaining',
  'postback_success',
  'postback_failed',
  'postback_success_rate',
  'whatsapp_queued',
  'whatsapp_accepted',
  'whatsapp_delivered',
  'whatsapp_failed',
  'whatsapp_dead_letter',
  'invoice_count',
  'invoice_amount_sum',
  'payment_paid_count',
  'payment_paid_amount',
] as const;
export type ReportingMetricId = (typeof REPORTING_METRIC_IDS)[number];

export type MetricSource =
  | 'leads'
  | 'rotator_clicks'
  | 'rotator_conversions'
  | 'postback_logs'
  | 'notification_queue'
  | 'notification_logs'
  | 'affiliate_invoices'
  | 'lead_payout_history';

export type ReportingMetricDefinition = {
  id: ReportingMetricId;
  name: string;
  formula: string;
  source: MetricSource;
  /** How duplicates are prevented for this metric. */
  dedupe: string;
  /** Currency applicable? */
  currency_aware: boolean;
  /** Timezone / business-date applicable? */
  timezone_aware: boolean;
  /** Affiliates may see this metric for own scope only (never lead rows). */
  affiliate_visible: boolean;
};

/** Canonical catalog — every dashboard metric must appear here. */
export const REPORTING_METRIC_CATALOG: readonly ReportingMetricDefinition[] = [
  {
    id: 'leads_sent',
    name: 'Leads sent',
    formula:
      'COUNT(DISTINCT lead projections attributed to scope) where status ∈ {created,accepted,filtered,sold,rejected,corrected}',
    source: 'leads',
    dedupe: 'One row per (source_integration_id, external_lead_id)',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: true,
  },
  {
    id: 'leads_accepted',
    name: 'Accepted leads',
    formula: 'COUNT where status ∈ {accepted, sold} (CI4 accepted, deduplicated)',
    source: 'leads',
    dedupe: 'Projection status is authoritative; sold implies accepted once',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: true,
  },
  {
    id: 'leads_sold',
    name: 'Sold leads',
    formula: 'COUNT where status = sold',
    source: 'leads',
    dedupe: 'Unique lead projection; sold_at / status from CI4 events',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: true,
  },
  {
    id: 'leads_filtered',
    name: 'Filtered leads',
    formula:
      'Report tables: COUNT of leads in scope whose status is not accepted and not sold. Affiliate dashboards: COUNT where status ∈ {filtered, rejected}.',
    source: 'leads',
    dedupe: 'Unique lead projection',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: true,
  },
  {
    id: 'payout',
    name: 'Payout',
    formula: 'SUM(payout) for sold leads in scope (authoritative ledger / projection)',
    source: 'lead_payout_history',
    dedupe: 'Unique event_id per payout ledger entry',
    currency_aware: true,
    timezone_aware: true,
    affiliate_visible: true,
  },
  {
    id: 'sell_rate',
    name: 'Sell rate',
    formula:
      'Report tables: sold / sent, null when sent = 0, shown as a percent. Affiliate dashboards: sold / accepted, null when accepted = 0.',
    source: 'leads',
    dedupe: 'Derived from sold and sent on report tables, or sold and accepted on affiliate dashboards',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: true,
  },
  {
    id: 'rotator_clicks',
    name: 'Rotator clicks',
    formula: 'COUNT(rotator_clicks) for rotator/destination/business_date',
    source: 'rotator_clicks',
    dedupe: 'Unique click_id per redirect',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: false,
  },
  {
    id: 'tracking_domain_clicks',
    name: 'Tracking domain clicks',
    formula: 'COUNT(rotator_clicks) where tracking_domain_id is set, grouped by domain',
    source: 'rotator_clicks',
    dedupe: 'Unique click_id per redirect; verify probes are not inserted',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: false,
  },
  {
    id: 'rotator_accepted',
    name: 'Rotator accepted (cap metric)',
    formula:
      'COUNT accepted conversions attributed to destination (global cap; sold does not increment)',
    source: 'rotator_conversions',
    dedupe: 'Unique conversion/event key; accepted once',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: false,
  },
  {
    id: 'rotator_sold',
    name: 'Rotator sold',
    formula: 'COUNT sold events attributed to destination click',
    source: 'rotator_conversions',
    dedupe: 'Unique sold event per lead/destination',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: false,
  },
  {
    id: 'rotator_fallback_clicks',
    name: 'Fallback clicks',
    formula: 'COUNT clicks where is_fallback = true (tracked separately; no regular-cap credit)',
    source: 'rotator_clicks',
    dedupe: 'Unique click_id',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: false,
  },
  {
    id: 'rotator_conversion_rate',
    name: 'Rotator conversion rate',
    formula: 'accepted / clicks (null when clicks = 0)',
    source: 'rotator_conversions',
    dedupe: 'Derived',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: false,
  },
  {
    id: 'rotator_caps_remaining',
    name: 'Caps remaining',
    formula: 'max(0, daily_cap - accepted) for non-fallback destinations',
    source: 'rotator_conversions',
    dedupe: 'Per (rotator_id, destination_id, business_date)',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: false,
  },
  {
    id: 'postback_success',
    name: 'Postback success',
    formula: "COUNT postback_logs where outcome = 'success'",
    source: 'postback_logs',
    dedupe: 'Idempotency key per attempt; success short-circuits retries',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: true,
  },
  {
    id: 'postback_failed',
    name: 'Postback failed',
    formula: "COUNT postback_logs where outcome = 'failed'",
    source: 'postback_logs',
    dedupe: 'Per attempt row',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: true,
  },
  {
    id: 'postback_success_rate',
    name: 'Postback success rate',
    formula: 'success / (success + failed) (null when both zero)',
    source: 'postback_logs',
    dedupe: 'Derived',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: true,
  },
  {
    id: 'whatsapp_queued',
    name: 'WhatsApp queued',
    formula: "COUNT queue items with status ∈ {pending, processing} or delivery_status = 'queued'",
    source: 'notification_queue',
    dedupe: 'Dedupe on (integration_id, event_id) and sold key',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: false,
  },
  {
    id: 'whatsapp_accepted',
    name: 'WhatsApp API accepted',
    formula: "COUNT logs/queue where delivery_status = 'accepted' (API accept ≠ delivered)",
    source: 'notification_logs',
    dedupe: 'Provider callback dedupe on (provider_message_id, provider_event_id)',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: false,
  },
  {
    id: 'whatsapp_delivered',
    name: 'WhatsApp delivered',
    formula: "COUNT where delivery_status ∈ {delivered, read}",
    source: 'notification_logs',
    dedupe: 'Callback event dedupe',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: false,
  },
  {
    id: 'whatsapp_failed',
    name: 'WhatsApp failed',
    formula: "COUNT where delivery_status = 'failed' or queue status = 'failed'",
    source: 'notification_queue',
    dedupe: 'Per queue item / log attempt',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: false,
  },
  {
    id: 'whatsapp_dead_letter',
    name: 'WhatsApp dead letter',
    formula: "COUNT where status/delivery_status = 'dead_letter'",
    source: 'notification_queue',
    dedupe: 'Per queue item after max attempts',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: false,
  },
  {
    id: 'invoice_count',
    name: 'Invoice count',
    formula: 'COUNT affiliate_invoices in period/status filter',
    source: 'affiliate_invoices',
    dedupe: 'Unique invoice_reference; unique (affiliate_id, period_start, period_end)',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: true,
  },
  {
    id: 'invoice_amount_sum',
    name: 'Invoice amount sum',
    formula: 'SUM(amount) of invoices in scope (settlement 2 dp half-up)',
    source: 'affiliate_invoices',
    dedupe: 'One invoice per affiliate period',
    currency_aware: true,
    timezone_aware: true,
    affiliate_visible: true,
  },
  {
    id: 'payment_paid_count',
    name: 'Payments paid count',
    formula: "COUNT invoices where payment_status = 'paid'",
    source: 'affiliate_invoices',
    dedupe: 'Invoice primary key',
    currency_aware: false,
    timezone_aware: true,
    affiliate_visible: true,
  },
  {
    id: 'payment_paid_amount',
    name: 'Payments paid amount',
    formula: "SUM(COALESCE(approved_amount, amount)) where payment_status = 'paid'",
    source: 'affiliate_invoices',
    dedupe: 'Invoice primary key',
    currency_aware: true,
    timezone_aware: true,
    affiliate_visible: true,
  },
] as const;

export function getMetricDefinition(
  id: ReportingMetricId,
): ReportingMetricDefinition | undefined {
  return REPORTING_METRIC_CATALOG.find((m) => m.id === id);
}

export function assertMetricCatalogComplete(): {
  ok: true;
} | { ok: false; missing: string[] } {
  const present = new Set(REPORTING_METRIC_CATALOG.map((m) => m.id));
  const missing = REPORTING_METRIC_IDS.filter((id) => !present.has(id));
  if (missing.length) return { ok: false, missing };
  return { ok: true };
}

export function metricFormulasDocumented(): boolean {
  return REPORTING_METRIC_CATALOG.every(
    (m) =>
      m.formula.trim().length > 0 &&
      m.source.trim().length > 0 &&
      m.dedupe.trim().length > 0,
  );
}

/** Re-export period helpers used by reporting surfaces. */
export { AFFILIATE_METRIC_PERIODS, computeSellRate, conversionRate };
export type { AffiliateMetricPeriod };

/** Default reporting timezone when system_settings unavailable. */
export const DEFAULT_REPORTING_TIMEZONE = 'UTC';
export const DEFAULT_REPORTING_CURRENCY = 'USD';

/**
 * Performance targets for aggregation queries (M08.8).
 * Documented expectations for ops; not hard SLOs without live DB.
 */
export const REPORTING_PERFORMANCE_TARGETS = {
  admin_dashboard_p95_ms: 1500,
  affiliate_report_p95_ms: 1000,
  export_rows_soft_limit: 50_000,
  audit_search_p95_ms: 1200,
  large_range_days_warn: 90,
} as const;
