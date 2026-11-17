# AFFLUXA Architecture Baseline (M01.1)

**Status:** Committed baseline for greenfield implementation  
**Date:** 2026-11-17  
**Repository:** `github.com/jaydeepjivani/Affluxa`  
**Discovery finding:** This repository is currently a **specification and delivery kit** (docs, prompts, trackers). There is **no application source code** yet. Subsequent M01 tasks scaffold and implement the product against these documents.

## Authoritative documents
| Document | Role |
|---|---|
| `docs/00_MASTER_PRODUCT_SPEC.md` | Product rules and scope |
| `docs/01_ARCHITECTURE.md` | Logical components and data constraints |
| `docs/03_DATA_SECURITY.md` | Permission matrix and controls |
| `docs/04_API_CI4_CONTRACT.md` | CI4 → AFFLUXA integration contract |
| `docs/05_UI_METRICS.md` | Navigation, branding, metric definitions |
| `docs/06_TESTING_OPERATIONS.md` | Required test layers and runbooks |
| `docs/07_GITHUB_WORKFLOW.md` | Branch/PR/review/merge policy |
| `docs/DECISION_LOG.md` | Approved ADRs and open confirmations |
| `docs/modules/Mxx-*.md` | Per-module task acceptance |
| `tracking/*` | Status, blockers, PR log |

## Approved technology stack
| Layer | Choice | Notes |
|---|---|---|
| Admin app | Next.js (App Router) | TypeScript; server components + Route Handlers for privileged work |
| Affiliate app | React Native / Expo | TypeScript; no individual lead data |
| Database / Auth / Storage | Supabase (PostgreSQL, Auth, Storage) | RLS mandatory; service role server-only |
| Integration API | Server-side versioned HTTP API | Hosted with admin/backend runtime (Next.js Route Handlers or dedicated worker); never client-callable with privileged secrets |
| Lead engine | Existing CI4 | Authoritative for lead acceptance/business rules (ADR-001) |
| WhatsApp | GREEN-API | Server-side only; async queue (ADR-008) |
| Optional cache | Redis | Only if measured volume justifies |

## Proposed monorepo layout (to be created from M01.2+)
```text
/
├── apps/
│   ├── admin/                 # Next.js admin panel
│   └── affiliate/             # Expo affiliate portal
├── packages/
│   ├── shared/                # Shared types, validators, metric helpers
│   ├── ui/                    # Design tokens / shared UI primitives (web-first)
│   └── config/                # ESLint/TS/Prettier shared configs
├── supabase/
│   ├── migrations/            # Versioned SQL migrations
│   ├── seed/                  # Non-secret seed data
│   └── tests/                 # RLS / SQL tests where feasible
├── workers/                   # Notification / retry / reporting jobs (later modules)
├── docs/                      # Specs, baseline, closeouts (existing)
├── tracking/                  # Implementation tracker (existing)
├── prompts/                   # Agent workflow prompts (existing)
├── tests/                     # Cross-cutting / baseline automation
└── package.json               # pnpm workspace root
```

## Conventions
- **Package manager:** `pnpm` workspaces.
- **Language:** TypeScript strict mode across apps and packages.
- **IDs:** UUID primary keys internally; retain external CI4 identifiers separately.
- **API versioning:** Integration API under `/v1/integration` (see contract).
- **Branching:** `cursor/<task-slug>-bb09` for cloud-agent work; align PR titles with task IDs (`M01.n — …`).
- **One task per PR** unless module docs explicitly group inseparable work.
- **Secrets:** Never commit service-role keys, HMAC secrets, GREEN-API tokens, or production credentials. Use environment variables / secret manager; never expose to clients.
- **Audit:** Sensitive admin actions write to `admin_audit_logs` (schema introduced in later M01 tasks).
- **Observability:** Structured server logs with request/event IDs; redact secrets and affiliate-inaccessible PII.

## Authority and data boundaries
- CI4 remains authoritative for lead submission, validation, distribution and business rules.
- AFFLUXA holds synchronized projections + portal/configuration data; it must not become a second acceptance engine.
- Affiliates never receive individual leads, customer details, or dynamic lead fields (ADR-002).
- Admin lead access is permissioned and audited.
- Rotator caps count accepted CI4 leads, globally per destination, exactly once, atomically (ADR-004–007).
- AFFLUXA outage must not block CI4 lead acceptance (transactional outbox).

## Authorization model (foundation target)
| Role | Identity source | Access pattern |
|---|---|---|
| Admin / Super Admin | Supabase Auth + `profiles.role` | Permissioned admin APIs; RLS allows admin policies |
| Affiliate | Supabase Auth + `profiles.affiliate_id` | Own aggregates/settings only; RLS denies cross-affiliate and lead tables |

Client-supplied role or affiliate ID must never escalate privileges. Derive identity from the authenticated session on the server.

## Failure handling baseline
- Public/admin APIs return controlled error envelopes; do not leak stack traces or secrets.
- Integration API responses must be retry-safe and idempotent where required by the contract.
- Background jobs (WhatsApp, postbacks) use durable queues with retries and dead-letter visibility.
- Maintenance mode (system settings) gates interactive admin/affiliate UX without disabling CI4 ingestion health checks unless explicitly configured later.

## Observability baseline
- Correlate CI4 `event_id` / `request_id` through ingestion logs.
- Audit configuration, branding publish, role changes and credential lifecycle.
- Metrics: request latency/error rates for integration and redirect paths (instrumentation in later modules).

## Environments
| Name | Purpose |
|---|---|
| `local` | Developer + CI agent; Supabase local or project branch |
| `staging` | Shared non-prod with CI4 sandbox / fixtures |
| `production` | Live; human-controlled deploys and PR merges (ADR-012) |

Exact hosting runtime for redirect engine and workers remains a technical confirmation item (see risks doc).

## Out of scope for M01.1
Scaffolding apps, migrations, auth UI, RLS policies, branding APIs and UI shells are **M01.2–M01.7**. This task only records discovery, architecture baseline, setup assumptions and automated documentation checks.
