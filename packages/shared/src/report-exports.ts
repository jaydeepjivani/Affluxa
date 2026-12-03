/**
 * M08.6 — CSV exports with permission filtering and PII guards.
 * Scheduled reports are not approved for v1 (document-only; no scheduler).
 */

import { assertAggregateOnly } from './affiliate-metrics';
import type { AppRole } from './index';
import { isAdminRole } from './index';
import { roleHasPermission, type Permission } from './permissions';

export const EXPORT_FORMATS = ['csv'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const EXPORT_REPORT_TYPES = [
  'admin_dashboard',
  'affiliate_aggregates',
  'rotator_tracking',
  'whatsapp',
  'finance',
] as const;
export type ExportReportType = (typeof EXPORT_REPORT_TYPES)[number];

export type ExportColumn = {
  key: string;
  header: string;
};

export type ExportRequest = {
  report_type: ExportReportType;
  format: ExportFormat;
  timezone: string;
  currency: string;
  period_start: string | null;
  period_end: string | null;
  /** Required for affiliate-scoped exports. */
  affiliate_id?: string | null;
};

export type ExportAccessContext = {
  role: AppRole;
  affiliate_id: string | null;
  permission: Permission;
  /** Employee grants. Ignored for admin, super_admin, and affiliate. */
  granted?: readonly Permission[];
};

const AFFILIATE_ALLOWED_REPORTS: ReadonlySet<ExportReportType> = new Set([
  'affiliate_aggregates',
]);

const FORBIDDEN_EXPORT_KEYS = [
  'fields',
  'customer',
  'email',
  'phone',
  'token',
  'secret',
  'password',
  'lead_id',
  'external_lead_id',
  'dynamic_fields',
  'request_url',
  'storage_path',
] as const;

/** Scheduled report jobs are out of scope until product approval. */
export const SCHEDULED_REPORTS_APPROVED = false;

export function isExportReportType(value: unknown): value is ExportReportType {
  return (
    typeof value === 'string' &&
    (EXPORT_REPORT_TYPES as readonly string[]).includes(value)
  );
}

export function assertExportAccess(
  ctx: ExportAccessContext,
  reportType: ExportReportType,
  requestAffiliateId?: string | null,
): { ok: true } | { ok: false; error: string } {
  const allowed =
    ctx.role === 'employee'
      ? (ctx.granted ?? []).includes(ctx.permission)
      : roleHasPermission(ctx.role, ctx.permission);
  if (!allowed) {
    return { ok: false, error: 'FORBIDDEN' };
  }

  if (isAdminRole(ctx.role) || ctx.role === 'employee') {
    if (ctx.permission !== 'reports.export' && ctx.permission !== 'reports.read') {
      return { ok: false, error: 'FORBIDDEN' };
    }
    return { ok: true };
  }

  // Affiliates: own aggregates only; never lead PII / admin reports.
  if (!AFFILIATE_ALLOWED_REPORTS.has(reportType)) {
    return {
      ok: false,
      error: 'Affiliates may only export own aggregate reports.',
    };
  }
  if (!ctx.affiliate_id) {
    return { ok: false, error: 'FORBIDDEN' };
  }
  if (requestAffiliateId && requestAffiliateId !== ctx.affiliate_id) {
    return { ok: false, error: 'FORBIDDEN' };
  }
  return { ok: true };
}

export function rowsContainForbiddenKeys(
  rows: Array<Record<string, unknown>>,
): string | null {
  for (const row of rows) {
    for (const key of FORBIDDEN_EXPORT_KEYS) {
      if (key in row) return key;
    }
    const nested = assertAggregateOnly(row);
    if (!nested.ok) return nested.error;
  }
  return null;
}

function escapeCsvCell(value: unknown): string {
  if (value == null) return '';
  let raw =
    typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : String(value);
  // Neutralize spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(raw)) {
    raw = `'${raw}`;
  }
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function buildCsv(input: {
  columns: ExportColumn[];
  rows: Array<Record<string, unknown>>;
  metadata?: {
    timezone: string;
    currency: string;
    period_start: string | null;
    period_end: string | null;
    generated_at: string;
    report_type: ExportReportType;
  };
  soft_limit?: number;
}): { ok: true; csv: string } | { ok: false; error: string } {
  const softLimit = input.soft_limit ?? 50_000;
  if (input.rows.length > softLimit) {
    return {
      ok: false,
      error: `Export exceeds soft limit of ${softLimit} rows.`,
    };
  }
  const forbidden = rowsContainForbiddenKeys(input.rows);
  if (forbidden) {
    return {
      ok: false,
      error: `Export blocked: forbidden key '${forbidden}'.`,
    };
  }

  const lines: string[] = [];
  if (input.metadata) {
    lines.push(
      `# report_type=${input.metadata.report_type}; timezone=${input.metadata.timezone}; currency=${input.metadata.currency}; period_start=${input.metadata.period_start ?? ''}; period_end=${input.metadata.period_end ?? ''}; generated_at=${input.metadata.generated_at}`,
    );
  }
  lines.push(input.columns.map((c) => escapeCsvCell(c.header)).join(','));
  for (const row of input.rows) {
    lines.push(
      input.columns.map((c) => escapeCsvCell(row[c.key])).join(','),
    );
  }
  return { ok: true, csv: `${lines.join('\n')}\n` };
}

export function flattenDashboardTotals(summary: {
  period: string;
  timezone: string;
  currency: string;
  totals: {
    sent: number;
    accepted: number;
    sold: number;
    filtered: number;
    payout: number;
    sell_rate: number | null;
  };
}): Array<Record<string, unknown>> {
  return [
    {
      period: summary.period,
      timezone: summary.timezone,
      currency: summary.currency,
      sent: summary.totals.sent,
      accepted: summary.totals.accepted,
      sold: summary.totals.sold,
      filtered: summary.totals.filtered,
      payout: summary.totals.payout,
      sell_rate: summary.totals.sell_rate,
    },
  ];
}

export const DASHBOARD_EXPORT_COLUMNS: ExportColumn[] = [
  { key: 'period', header: 'period' },
  { key: 'timezone', header: 'timezone' },
  { key: 'currency', header: 'currency' },
  { key: 'sent', header: 'sent' },
  { key: 'accepted', header: 'accepted' },
  { key: 'sold', header: 'sold' },
  { key: 'filtered', header: 'filtered' },
  { key: 'payout', header: 'payout' },
  { key: 'sell_rate', header: 'sell_rate' },
];
