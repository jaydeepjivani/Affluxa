# M07 PR Review — Independent Assessment

- PR: https://github.com/jaydeepjivani/Affluxa/pull/27
- Branch: `cursor/m07-invoice-payment-9d3c`
- Module: M07 Invoice & Payment Management (M07.1–M07.7)
- Reviewer role: Independent senior engineer (challenge review; do not assume correctness)
- Date: 2026-11-17 (Asia/Calcutta)

## Verdict

**Ready for merge after finding resolution** (local automated path). Live Supabase RLS/storage remain environment-blocked (F15).

## Findings

| ID | Severity | Title | Status |
|---|---|---|---|
| F1 | High | Generation never hydrated from `lead_payout_history` | Resolved — `hydrateLedgerFromDatabase()` service-role read before preview/generate; memory fallback ADR-037 |
| F2 | High | `roundHalfUp` float half-up failures | Resolved — decimal exponent rounding + `1.005`/`1.015` tests |
| F3 | High | Approve accepted arbitrary amounts | Resolved — reconcile gate + `allow_discrepancy`/`discrepancy_reason` |
| F4 | High | Snapshots/history SELECT-only grants | Resolved — GRANT INSERT/UPDATE/DELETE under admin RLS |
| F5 | High | Document INSERT lacked status/owner checks | Resolved — trigger status gate + affiliate/invoice ownership |
| F6 | Medium | Approve set pending without history | Resolved — `null → pending` history row on approve |
| F7 | Medium | No `admin_audit_logs` writes | Resolved — best-effort audit in finance-service |
| F8 | Medium | Portal stub bypassed status machine | Resolved — shared `canAffiliateUploadInvoice` / `invoiceStatusAfterUpload` |
| F9 | Medium | Affiliate UI lacked upload action | Resolved — `uploadInvoiceDocument` + tests |
| F10 | Medium | `null → paid` allowed; invoice paid skip FSM | Resolved — payment null only → pending/processing; invoice FSM on paid |
| F11 | Medium | Overclaimed AC vs static tests | Resolved — behavioral tests expanded; live RLS documented blocker |
| F12 | Low | Zero-event invoices generated | Resolved — skip by default; `include_zero` opt-in |
| F13 | Low | Weak ledger hash | Resolved — SHA-256 when Node crypto available |
| F14 | Low | Over-permissive invoice transitions | Resolved — narrowed document-backed paths |
| F15 | Informational | Live Supabase/storage blocked | Open — `tracking/BLOCKERS.md` |
| F16 | Informational | Tracker Not Started | Resolved in closeout |

## What works (do not regress)

- Period uniqueness + duplicate skip / force regenerate
- Unique `invoice_reference`
- Admin `invoices.manage` + affiliate owner scoping
- Cross-affiliate upload blocked
- Storage path contract + status-gated upload trigger
