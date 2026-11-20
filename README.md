# AFFLUXA — Affiliate Performance & Lead Distribution Platform

**Tagline:** Connect. Track. Optimize. Grow.

AFFLUXA is a white-label affiliate and lead-exchange management platform with:
- Next.js Admin Panel
- React Native / Expo Affiliate Portal
- Supabase PostgreSQL, Auth and Storage
- Existing CodeIgniter 4 (CI4) lead exchange as the authoritative lead-processing system
- Secure CI4-to-AFFLUXA lead ingestion API
- Dynamic landing-page rotator
- GREEN-API WhatsApp notifications
- Invoices, payments, analytics and audit trails

> This repository kit is the implementation specification and delivery workflow. It is not the application source code. Build the product task-by-task against these documents.

## Start here
1. Read `docs/00_MASTER_PRODUCT_SPEC.md`.
2. Read `docs/01_ARCHITECTURE.md` and `docs/02_ROADMAP.md`.
3. Read the technical baseline in `docs/baseline/` (architecture, setup report, risks).
4. Read the relevant `docs/modules/Mxx-*.md` file in full.
5. For operator how-tos (campaigns, tracking links, invoices, etc.), open admin **Help & Guides** (`/help`) or see `docs/guides/README.md`.
6. Use `tracking/IMPLEMENTATION_TRACKER.md` to find task status and dependencies.
7. Execute one task or one explicitly requested module using `prompts/Execute-Module.md`.

## Baseline checks
```bash
pnpm install
pnpm test
pnpm --filter admin build
```

Foundation setup runbook: `docs/baseline/SETUP_RUNBOOK.md`.

## One-prompt workflow
Save/use `prompts/Execute-Module.md` in your coding agent. Your input can be just:
- `M01` — execute the next dependency-ready task(s) in M01, in order, until the module is complete or blocked.
- `M04.3` — execute only that task, including review/fix/re-review and task closeout.
- `M04` — execute all tasks in M04 sequentially, stopping at genuine blockers and respecting dependencies.

The agent must not claim a module is complete until all task acceptance criteria, required checks, review findings and closeout records are satisfied. PR merging remains a human-controlled action unless repository policy explicitly authorizes automation.

## Nine modules
| ID | Module |
|---|---|
| M01 | Platform Foundation & System Configuration |
| M02 | Admin Management |
| M03 | Lead & Tracking Management |
| M04 | Dynamic Link Rotator |
| M05 | Affiliate Portal |
| M06 | WhatsApp Notification System |
| M07 | Invoice & Payment Management |
| M08 | Analytics, Reporting & Audit |
| M09 | Lead Ingestion API & CI4 Integration |

## Project rules
- CI4 remains authoritative for existing lead submission, validation, distribution and business rules.
- Supabase is the AFFLUXA application/reporting database; synchronize via secure server-side APIs.
- Never expose service-role keys, API secrets, HMAC secrets or GREEN-API tokens to client apps.
- Affiliates must never receive individual lead records or customer/dynamic lead fields.
- Admin can access complete lead records subject to authorization and audit.
- Rotator caps are global per rotator and count successfully accepted leads, exactly once.
- When all regular rotator destinations are capped, use the configured fallback.
- WhatsApp sold-lead notifications are asynchronous and must not block CI4 lead processing.
- All material financial, security, configuration and tracking changes must be auditable.

See `docs/DECISION_LOG.md` for approved decisions and open questions.
