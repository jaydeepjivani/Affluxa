# Independent PR Review — M08 (#29)

Reviewer stance: independent senior engineer (automated Stage 4).
Date: 2026-11-17 (Asia/Calcutta)

## Findings

| ID | Severity | Status | Summary |
|---|---|---|---|
| F1 | High | Fixed | Analytics always used in-memory stores; added best-effort DB hydrate for leads + explicit ADR-042 fallback |
| F2 | High | Fixed | Period filters applied consistently to finance/postback/WhatsApp windows; rotator remains business-date scoped (documented) |
| F3 | High | Fixed | Lead aggregation dedupes by `(integration_id, external_lead_id)` when present |
| F4 | High | Fixed | Affiliate `reconciles` no longer true when breakdowns empty but sent > 0 |
| F5 | High | Fixed | WhatsApp report uses queue `status` + delivery_status and reconciles against log outcomes |
| F6 | High | Fixed | Affiliate CSV export via `/api/affiliate/reports/export` (session-scoped) |
| F7 | High | Fixed | Audit list: Supabase query errors return failure; memory only when client unavailable |
| F8 | High | Fixed | Added runtime dual-affiliate isolation + aggregate-only tests |
| F9 | High | Fixed | Tracking report uses platform rotator rollup when rotator_id omitted |
| F10 | Medium | Fixed | CSV formula-injection neutralization (`=+-@` prefix) |
| F11 | Medium | Fixed | Removed unimplemented `audit_logs` export type until dedicated path exists |
| F12 | Medium | Fixed | Timezone validation with UTC fallback |
| F13 | Medium | Fixed | Dashboard empty-state considers rotator/WhatsApp activity |
| F14 | Medium | Fixed | Nested privacy walk + export soft row limit |
| F15 | Medium | Fixed | Admin aggregate export uses request affiliate_id when provided |
| F16 | Medium | Accepted | Multi-currency summed without FX — documented in ANALYTICS.md (ledger currency per invoice remains authoritative) |
| F17 | Low | Fixed | Align admin sent-status set with affiliate SENT_STATUSES |
| F18 | Info | Accepted | XLSX deferred (ADR-040); scheduled reports not approved |

## Residual blockers
- Live DB performance measurement / migration apply (BLOCKERS / ADR-042) — environmental, not code.
