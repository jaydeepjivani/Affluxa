# Risks and Open Questions (M01.1)

## Implementation risks
| ID | Risk | Impact | Mitigation |
|---|---|---|---|
| R-001 | Repository is docs-only; full product must be scaffolded | High delivery surface for M01 | Build sequentially per task; keep PRs focused; establish workspace early in M01.2 |
| R-002 | No Supabase project credentials in agent environment | Blocks live migration apply / Auth E2E | Use local Supabase when CLI available; otherwise ship migrations + SQL tests and mark live apply Blocked with evidence |
| R-003 | No CI workflows yet | Regressions may land unnoticed | Add GitHub Actions with lint/typecheck/unit tests when monorepo exists |
| R-004 | Hosting runtime for redirect engine undecided | Wrong latency/scaling assumptions | Keep redirect as server route initially; document swap path |
| R-005 | Affiliate Expo vs web scope ambiguous | Extra UI surface | Ship native Expo app first; web only if explicitly approved |
| R-006 | Canonical CI4 status vocabulary not finalized | Mapping bugs in M09/M03 | Keep mapping configurable; do not hard-code irreversible enums beyond placeholders |
| R-007 | Secret mishandling during scaffolding | Credential leak | `.gitignore` env files; never print secrets; service role server-only |
| R-008 | Premature feature coupling across modules | Rework | Honor roadmap; design M09 contracts during M01/M02 without implementing full ingestion yet |

## Open questions (from DECISION_LOG + discovery)
These require product/ops confirmation; they do **not** block M01.1 documentation closeout.

| Topic | Question | Needed for |
|---|---|---|
| Status vocabulary | Final CI4 → AFFLUXA status map | M09 / M03 |
| Currency / ledger | Precision and payout ledger semantics | M07 / M08 |
| Hosting | Exact runtime for integration API + redirect engine | M01.3+ ops, M04, M09 |
| GREEN-API | Webhook auth and delivery status semantics | M06 — resolved by ADR-033; retention/legal still open |
| Retention / PII | Legal retention and deletion policy | All modules |
| Postbacks | Affiliate-editable vs admin-only per campaign | M03 / M05 |
| Supabase access | Provide project URL + service role (secret store) for staging | M01.2+ live verification |
| Affiliate web | Is Expo web target in scope for v1? | M01.7 / M05 |

## Non-blockers for M01.1
- Missing application code is expected; this task documents that state.
- Missing CI is recorded; introduction deferred to scaffolding tasks.
- Unresolved product questions above are tracked; safe defaults will be used where backward-compatible until confirmed.
