# M07 PR Review — Independent Assessment

- PR: https://github.com/jaydeepjivani/Affluxa/pull/27
- Branch: `cursor/m07-invoice-payment-9d3c` @ `9eb5763`
- Module: M07 Invoice & Payment Management (M07.1–M07.7)
- Reviewer role: Independent senior engineer (challenge review; do not assume correctness)
- Date: 2026-11-17

## Verdict

**Not ready to merge against module acceptance.** Domain rules and in-memory lifecycle tests are a solid skeleton, but several High findings break financial correctness, production wiring claimed by ADR-037, DB write/audit paths, and status-gated uploads. PR acceptance checkboxes overclaim relative to what the code actually does.

## Acceptance criteria map

| AC (from `docs/modules/M07-Invoice-Payment-Management.md`) | Assessment |
|---|---|
| Unique invoice references and auditable period calculations | **Partial** — reference format + unique index exist; period TZ helpers exist; JS `roundHalfUp` is wrong on `.x05` floats; audit is process-local only |
| Totals reconcile to authoritative payout ledger; duplicate period handling | **Fail / partial** — memory store reconciles seeded ledger; app never reads `lead_payout_history` / `sum_affiliate_payout_for_period`; approve can diverge from ledger; period uniqueness relies on M05 unique constraint (good) + app skip (good) |
| Affiliate can upload only own invoice documents | **Partial** — BFF/memory ownership checks pass; SQL insert policy lacks status gate; no real storage bytes; affiliate screen has no upload action |
| State transitions validated and auditable | **Partial** — shared FSM used in memory store; no DB enforcement; approve→`pending` skips payment history; no `admin_audit_logs` writes |
| Affiliate sees own status only; changes audited | **Partial** — list/detail scoped; payment history SELECT RLS OK; audited only in memory `audit[]` |
| No cross-affiliate financial access | **Mostly pass** (app path) — upload/detail forbid cross-affiliate; RLS owner SELECT present |
| Financial acceptance tests; no unresolved discrepancy | **Fail** — unit tests pass on memory path; no float edge cases; no discrepancy block on approve; security/migration tests are static string matches only; live RLS blocked |

## Findings

| ID | Severity | Finding | Evidence | Recommended fix |
|---|---|---|---|---|
| F1 | **High** | Invoice generation never reads the authoritative payout ledger. `finance-service` always uses `FinanceMemoryStore.ledger`, populated only via test `seedLedger`. SQL RPC `sum_affiliate_payout_for_period` is dead code. ADR-037 / FINANCE.md claim production uses service-role aggregation; no app path does. Same class of defect as M05 F6 (unused RPC / memory-only). | `apps/admin/src/lib/finance/finance-service.ts` (all calls → `getFinanceRuntimeStore()`); `packages/shared/src/finance-store.ts` `generateInvoices` / `previewSettlement`; `supabase/migrations/20261117170000_m07_invoice_payment.sql` (`sum_affiliate_payout_for_period`); `docs/baseline/FINANCE.md` Runtime section; `docs/DECISION_LOG.md` ADR-037 | Implement ledger load: service-role call to `sum_affiliate_payout_for_period` (and/or event listing for snapshots) with memory fallback. Persist invoices + snapshots to Supabase. Add regression test that generation fails closed when ledger source is empty/unwired in “live” mode. Do not check M07.2 AC until this exists. |
| F2 | **High** | `roundHalfUp` uses IEEE float scaling and mis-rounds classic half-up cases (e.g. `1.005` → `1`, `1.015` → `1.01`). Financial module claiming ADR-034 half-up precision cannot ship this. | `packages/shared/src/finance.ts` `roundHalfUp`; repro: `1.005 * 100 === 100.49999999999999` → `Math.floor(abs + 0.5) === 100`; tests only cover `1.225` / `1.224` | Rewrite with decimal/integer cents (string or scaled BigInt), or round via string/`Number.EPSILON`-safe decimal library. Add tests for `*.x05` and multi-entry sum-then-round. Align with PG `numeric` rounding used in RPC. |
| F3 | **High** | Approval allows arbitrary `approved_amount` with no reconciliation gate or discrepancy record. Detail page *shows* reconciliation but `reviewInvoice` never consults it. Violates “no unresolved discrepancy” / ledger reconcile AC. | `packages/shared/src/finance-store.ts` `reviewInvoice` (sets `approved_amount` from options or invoice.amount); `validateApproveRejectInput` accepts any non-negative; `apps/admin/src/app/invoices/[id]/page.tsx` review form exposes free `approved_amount` | On approve: default to ledger/invoice amount; if override ≠ reconciled amount, require explicit discrepancy reason and persist it (notes insufficient alone). Block approve when `reconcileInvoice` fails unless override workflow is intentional and audited. Add tests. |
| F4 | **High** | `invoice_payout_snapshots` and `invoice_payment_history` grant **SELECT only** to `authenticated`, yet define admin `FOR ALL` policies. Without `GRANT INSERT/UPDATE`, authenticated admins cannot write audit/snapshot rows (Postgres privileges ∩ RLS). Mirrors M06 F5. | `supabase/migrations/20261117170000_m07_invoice_payment.sql` lines ~79–80, ~127–128 vs admin ALL policies | `GRANT INSERT, UPDATE, DELETE` (or at least INSERT) on both tables to `authenticated` under admin policies, **or** document service_role-only writes and enforce that in the service. Add migration test asserting grants. |
| F5 | **High** | DB document INSERT policy (M05) does not gate on invoice status. Affiliates with INSERT can attach documents to `approved`/`paid` invoices via Supabase even though memory `canAffiliateUploadInvoice` blocks that. Trigger only validates path shape, not status or `documents.affiliate_id = invoices.affiliate_id`. | `supabase/migrations/20261117150000_m05_affiliate_portal.sql` `affiliate_invoice_documents_affiliate_insert`; M07 trigger `guard_invoice_document_storage_path`; `packages/shared/src/finance.ts` `canAffiliateUploadInvoice` | Extend WITH CHECK / trigger: invoice must be uploadable status; `NEW.affiliate_id` must equal `affiliate_invoices.affiliate_id` for `NEW.invoice_id`. Add security test assertions on SQL. |
| F6 | **Medium** | Payment audit gap: approving an invoice sets `payment_status = pending` without appending `invoice_payment_history`. Only `updatePayment` writes history. M07.5 “changes audited” incomplete for the first payment state. | `packages/shared/src/finance-store.ts` `reviewInvoice` (~457) vs `updatePayment` (~534–546) | On approve, insert history row `null → pending` (or leave payment null until explicit payment update). Mirror in SQL trigger/RPC when persisted. |
| F7 | **Medium** | Finance actions never write `admin_audit_logs` (unlike WhatsApp service). Audits live only in process-local `FinanceMemoryStore.audit[]`, lost on restart and invisible on `/audit-logs`. | `packages/shared/src/finance-store.ts` `writeAudit`; compare `apps/admin/src/lib/whatsapp/whatsapp-service.ts` `writeAudit` → `admin_audit_logs` | Persist generate/upload/approve/reject/payment updates to `admin_audit_logs` (best-effort when Supabase available). |
| F8 | **Medium** | Portal stub upload fallback bypasses M07 status machine: rejected invoices can “upload” without status→`uploaded`; no audit. Dual path = inconsistent enforcement. | `apps/admin/src/lib/affiliate-portal/portal-service.ts` `uploadAffiliateInvoiceDocument` fallback (~461–468) | Route all uploads through `FinanceMemoryStore.uploadDocument` (or shared helper). Remove or harden stub path. |
| F9 | **Medium** | Affiliate finance UI lists fields but has **no upload action** wired through `InvoicesScreen` / App registry (client method exists unused). M07.3/M07.6 incomplete for end-user upload. | `apps/affiliate/src/screens/InvoicesScreen.ts`; `apps/affiliate/src/api/client.ts` `uploadInvoice`; `apps/affiliate/src/app/App.ts` only registers copy | Add upload flow (file meta → BFF) with status gating and error surfacing; tests for happy path + forbidden. |
| F10 | **Medium** | Payment FSM allows `null → paid` (and `null → failed`) in one step; invoice `paid` flip in `updatePayment` skips `canTransitionInvoiceStatus`. Weak process control for settlement. | `packages/shared/src/finance.ts` `PAYMENT_TRANSITIONS.null`; `finance-store.ts` `updatePayment` sets `invoice_status = 'paid'` without invoice FSM check | Restrict null→pending/processing only (or require pending before paid). Always validate invoice transition when moving to `paid`. |
| F11 | **Medium** | “Financial acceptance / security” tests are largely static SQL/source greps. No executed RLS, no float discrepancy cases, no approve-vs-ledger conflict, no concurrent duplicate-period race. PR marks ACs done anyway. | `tests/migrations/m07-invoice-payment.test.js`; `tests/security/m07-finance-isolation.test.js`; `packages/shared/src/finance.test.ts`; PR body checkboxes | Keep static tests; add behavioral tests for F2–F5/F6/F10. Record live RLS as open blocker (do not claim AC complete). Update tracker honestly. |
| F12 | **Low** | Generation creates invoices for affiliates with **zero** ledger events (amount `0`). Operational noise; unclear product intent. | `finance-store.ts` `generateInvoices` loops all `previews` without `event_count`/`gross_amount` threshold | Skip zero-event affiliates by default; optional `include_zero` flag. Document in FINANCE.md. |
| F13 | **Low** | `ledgerSnapshotHash` is a 32-bit string hash — weak for “immutable generation audit” claims; collisions feasible. | `packages/shared/src/finance.ts` `ledgerSnapshotHash` | Use SHA-256 (Node `crypto`) of sorted event ids + amounts + currency. |
| F14 | **Low** | Invoice FSM allows `awaiting_upload → under_review` and `rejected → under_review` without document; unused by service today but permissive if any caller uses raw transitions. | `packages/shared/src/finance.ts` `INVOICE_TRANSITIONS` | Narrow transitions to document-backed paths only. |
| F15 | **Informational** | Live Supabase apply, Auth/RLS E2E, and private bucket/signed URLs remain environment-blocked (consistent with ADR-019/037 + `tracking/BLOCKERS.md`). Not a substitute for fixing F1–F5. | PR body Limitations; `tracking/BLOCKERS.md` | Keep blocker; still implement dual-path code + grants/tests. |
| F16 | **Informational** | Tracker still shows M07 “Not Started”; PR claims tasks complete. | `tracking/MODULE_STATUS.md`, `tracking/IMPLEMENTATION_TRACKER.md` | Update after findings resolved / accepted. |

## What works (do not regress)

- Period uniqueness `(affiliate_id, period_start, period_end)` already in M05; duplicate skip + `force_regenerate` only for `draft`/`awaiting_upload` in memory store.
- Unique `invoice_reference` index + `INV-YYYYMM-####` formatter.
- Admin APIs/pages gated on `invoices.manage`; affiliate BFF on `affiliate.invoices.*` with owner checks on detail/upload.
- Cross-affiliate upload blocked in `FinanceMemoryStore` + finance-service tests.
- Payment history / snapshot RLS SELECT isolation policies exist (affiliate `current_affiliate_id()`).
- Storage path contract helper + trigger basename/path prefix check (incomplete without F5).
- Nav entries for admin invoices/payments and affiliate invoices already present.

## Recommended fix order

1. **F2** rounding (correctness foundation) + tests  
2. **F1** ledger RPC / persistence wiring (or explicitly downgrade ADR-037 and uncheck M07.2 until wired)  
3. **F4** grants for history/snapshots  
4. **F5** SQL upload status + affiliate/invoice consistency  
5. **F3** approve reconciliation gate  
6. **F6–F10** audit completeness, portal path, affiliate upload UI, payment FSM  
7. **F11–F14** tests/docs/tracker hygiene  

## Module acceptance gate

Per module-level acceptance: *no unresolved Critical/High; Medium only if explicitly accepted and documented.*

**Current open High: F1–F5.** Merge blocked until those are fixed or explicitly accepted with ADR/blocker updates and unchecked ACs.
