# Analytics, Reporting & Audit (M08)

## Objective
Accurate platform, affiliate, campaign, rotator, postback, WhatsApp and finance reporting with auditable administration. Affiliates receive **aggregate-only** data (ADR-002 / ADR-030).

## Metric catalog (M08.1)
Machine-readable definitions live in `packages/shared/src/reporting-metrics.ts` (`REPORTING_METRIC_CATALOG`). UI summary: `docs/05_UI_METRICS.md`.

| Rule | Decision |
|---|---|
| Timezone | Configured reporting / rotator timezone (default `UTC`) |
| Currency | Invoice/lead currency; settlement uses 2 dp half-up (ADR-034) |
| Deduplication | Lead identity `(integration_id, external_lead_id)`; rotator accepted once; WhatsApp event/sold keys; postback idempotency keys |
| Sell rate | `sold / accepted` (null when accepted = 0) |
| Cap metric | Successfully accepted leads only (ADR-004); sold does not increment |

## Surfaces
| Surface | Path / API | Permission |
|---|---|---|
| Admin dashboard | `/dashboard`, `GET /api/analytics/dashboard` | `reports.read` |
| Metric catalog | `GET /api/analytics/metrics` | `reports.read` |
| Reports hub | `/reports`, tracking/whatsapp/finance APIs | `reports.read` |
| CSV export (admin) | `GET /api/analytics/export` | `reports.export` |
| CSV export (affiliate own aggregates) | `GET /api/affiliate/reports/export` | `affiliate.dashboard.read` |
| Affiliate aggregates | `GET /api/affiliate/dashboard`, `GET /api/affiliate/reports` | `affiliate.dashboard.read` |
| Audit explorer | `/audit-logs`, `GET /api/audit-logs` | `audit.read` |

## Reconciliation
- Admin dashboard: affiliate + campaign + trend sent sums equal platform sent.
- Rotator: `analyticsReconciles` (destination sums = totals).
- WhatsApp: queue delivery-status histogram equals queue length.
- Finance: invoice status histogram equals invoice count; paid amount uses `approved_amount ?? amount`.

## Exports (M08.6)
- Format: CSV only.
- Metadata comment line includes timezone, currency, period bounds, generated_at.
- Affiliates may export **own aggregates only**; cannot export finance/admin/rotator/audit reports.
- Forbidden keys (`fields`, customer PII, secrets, lead ids) block export generation.
- **Scheduled reports are not approved** (`SCHEDULED_REPORTS_APPROVED = false`).

## Audit explorer (M08.7)
- Filters: q, action, actor_id, resource_type, correlation_id, pagination.
- Metadata redacted via `redactAuditMetadata` (tokens/secrets/PII → `[REDACTED]`).
- Before/after summaries extracted from metadata when present.
- Retention target: **365 days**. Tamper resistance: append-oriented table; no authenticated UPDATE/DELETE; service-role retention only.

## Runtime
`hydrateLeadsForAnalytics()` best-effort reads `leads` via service role when configured; otherwise analytics aggregate in-memory lead/rotator/WhatsApp/finance stores (ADR-042). Rotator counters are **business-date** scoped (daily caps). Multi-currency payouts are summed without FX — invoice currency remains authoritative per record. Production should prefer SQL indexes from `20261117180000_m08_analytics_reporting_audit.sql`.

## Performance targets (M08.8)
Documented in `REPORTING_PERFORMANCE_TARGETS` (admin dashboard p95 1.5s, affiliate report 1s, audit search 1.2s, export soft limit 50k rows).

Live staging measurement (2026-11-18, 20 iterations, current row volume):

| Path | Target p95 | Measured p95 | Result |
|---|---|---|---|
| Admin dashboard leads scan | 1500 ms | 333 ms | Pass |
| Affiliate report period | 1000 ms | 314 ms | Pass |
| Audit search by action | 1200 ms | 311 ms | Pass |

Evidence: `docs/baseline/M08_REPORTING_P95_EVIDENCE.json`. Re-run: `pnpm live:measure-m08-p95`.

## Testing
```bash
pnpm test:m08
pnpm --filter @affluxa/shared test
pnpm --filter admin test
pnpm typecheck
pnpm --filter admin build
```
