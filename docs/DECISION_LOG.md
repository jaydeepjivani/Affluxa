# AFFLUXA Decision Log

| ID | Decision | Status |
|---|---|---|
| ADR-001 | CI4 remains authoritative for existing lead submission, validation, distribution and business rules. | Approved |
| ADR-002 | Affiliate portal never exposes individual lead records, customer details or dynamic lead fields. | Approved |
| ADR-003 | Rotator supports weights and daily caps together. | Approved |
| ADR-004 | Rotator cap counts successfully accepted CI4 leads. | Approved |
| ADR-005 | Rotator cap is global per rotator/destination, shared across affiliates. | Approved |
| ADR-006 | All regular destinations capped -> configured fallback; track fallback separately. | Approved |
| ADR-007 | Rotator cap must be atomic and duplicate-safe. | Approved |
| ADR-008 | WhatsApp sold-lead notification uses GREEN-API and asynchronous queue. | Approved |
| ADR-009 | System branding/configuration is admin-customizable. | Approved |
| ADR-010 | CI4 synchronizes leads/events to AFFLUXA through secure API and outbox. | Approved |
| ADR-011 | Nine major modules are the project breakdown. | Approved |
| ADR-012 | PR merge remains human-controlled unless explicitly authorized. | Approved |
| ADR-013 | Greenfield monorepo uses pnpm workspaces with `apps/admin` (Next.js), `apps/affiliate` (Expo), `packages/*`, and `supabase/migrations`. | Approved (M01.1 baseline) |
| ADR-014 | Integration API and rotator redirect initially ship as trusted server routes colocated with the backend/admin deployment; may split later for scale. | Approved (provisional M01.1) |
| ADR-015 | Affiliate v1 ships as Expo native app; Expo web is out of scope unless separately approved. | Approved (provisional M01.1) |
| ADR-016 | CI4 integration API authenticates with per-integration HMAC-SHA256 (`timestamp.requestId.rawBody`), not bearer tokens in production. | Approved (M09) |
| ADR-017 | Canonical lead projection (`leads` + history) is introduced in M09 for sync; M03 consumes/extends it for admin UX. Affiliates never SELECT lead tables. | Approved (M09) |
| ADR-018 | Integration secrets are shown once at issuance, stored encrypted (`AFFLUXA_CREDENTIAL_ENCRYPTION_KEY`) + hashed; revoked keys fail immediately. | Approved (M09) |
| ADR-019 | Local/CI without live Supabase may use an in-process integration store for admin+ingest; production persists via migrations/service role. | Approved (M09; environmental) |
| ADR-020 | Admin lead list/detail reads the M09 `leads` projection; M03 extends with filter logs, tracking-link generations and postback config/logs. | Approved (M03) |
| ADR-021 | Tracking-link `affiliate_id`/`campaign_id` are locked server-side; client extras cannot retarget attribution. | Approved (M03.5) |
| ADR-022 | Postback URL templates are https-only with SSRF/private-host rejection; secrets never returned after write; dispatch retries are idempotent. | Approved (M03.6/M03.7) |
| ADR-023 | Until M05, affiliate postback/link self-service is deferred; admin manages postbacks/tracking links via `leads.manage`. | Approved (M03; provisional) |
| ADR-024 | Rotator destination selection uses Smooth Weighted Round Robin with persisted per-destination `current_weight`. | Approved (M04.4) |
| ADR-025 | Rotator destination macros are an allow-list; unknown macros fail closed; rendered values are URL-encoded. | Approved (M04.2) |
| ADR-026 | Local/CI rotator runtime may use in-memory `RotatorMemoryStore` when live Supabase is unavailable; production uses migrations + service role for redirects/caps (extends ADR-019). | Approved (M04; environmental) |
| ADR-027 | Public rotator redirects are served at `/r/{slug}` without admin session cookies; destination URLs must remain https-only. | Approved (M04.3/M04.8) |
| ADR-028 | Affiliates may manage their own postback configs and read own redacted delivery logs via `/api/affiliate/postbacks*`; cross-affiliate access remains forbidden. Supersedes ADR-023 deferral. | Approved (M05.4) |
| ADR-029 | Affiliate portal BFF lives under admin deployment `/api/affiliate/*` with `requireAffiliateSession`; Expo client never receives service-role keys or lead-detail payloads. | Approved (M05) |
| ADR-030 | Affiliate dashboard metrics are aggregate-only (SECURITY DEFINER RPC + shared aggregators); affiliates never SELECT `leads` or receive `fields`/customer PII. | Approved (M05.2) |
| ADR-031 | WhatsApp template macros are an allow-list without customer PII macros by default; unknown macros fail closed. | Approved (M06.3) |
| ADR-032 | Local/CI WhatsApp runtime may use in-memory `WhatsAppMemoryStore` when live Supabase is unavailable; production uses M06 migrations + service role (extends ADR-019). | Approved (M06; environmental) |
| ADR-033 | GREEN-API webhooks use `webhookUrl` + `webhookUrlToken` (HTTP `Authorization` header; raw or Bearer). Affluxa does not use a `GREEN_API_WEBHOOK_SECRET` env. Delivery statuses are `accepted` (API accept) ≠ `sent`/`delivered`/`read`/`failed`, with callback dedupe on `(provider_message_id, provider_event_id)`. | Approved (M06.6; clarified 2026-11-18) |
| ADR-034 | Settlement currency precision is 2 decimal places (matching `lead_payout_history`); amounts round half-up to 2 dp at generation/approval while invoice columns remain `numeric(18,4)`. | Approved (M07.1) |
| ADR-035 | Generated settlement statement (`affiliate_invoices`) and affiliate-uploaded tax invoice (`affiliate_invoice_documents`) are separate artifacts. Monthly periods use calendar months in configured IANA timezone; unique references `INV-YYYYMM-####`; duplicate period generation is skipped unless force-regenerate on draft/awaiting_upload. | Approved (M07.1/M07.2) |
| ADR-036 | Admin finance APIs require `invoices.manage`; affiliates remain owner-scoped via `affiliate.invoices.*` and RLS. Payment transitions append `invoice_payment_history`. | Approved (M07.4/M07.5) |
| ADR-037 | Local/CI finance runtime may use in-memory `FinanceMemoryStore` when live Supabase is unavailable; production uses M07 migrations + service-role ledger aggregation (extends ADR-019). | Approved (M07; environmental) |
| ADR-038 | Reporting metrics use a single catalog (`REPORTING_METRIC_CATALOG`) with timezone-aware period bounds and sell rate = sold/accepted (null-safe). | Approved (M08.1) |
| ADR-039 | Admin reports require `reports.read` / `reports.export`; affiliates may only read/export own aggregates — never lead rows, finance admin reports, or audit logs. | Approved (M08.2/M08.3/M08.6) |
| ADR-040 | CSV exports only in v1; scheduled reports are **not** approved (`SCHEDULED_REPORTS_APPROVED=false`) until product owner enables them. | Approved (M08.6) |
| ADR-041 | Audit explorer redacts sensitive metadata; retention target 365 days; append-only for authenticated roles (service-role retention jobs only). | Approved (M08.7) |
| ADR-042 | Local/CI analytics may aggregate in-memory lead/rotator/WhatsApp/finance stores when live Supabase is unavailable (extends ADR-019/026/032/037). | Approved (M08; environmental) |
| ADR-043 | Staging Supabase project credentials are configured via Cursor secrets; schema/migrations/storage buckets are applied. ADR-019/026/032/037/042 memory runtimes remain until service-role repositories are wired for production cutover. | Approved (2026-11-18 live enablement) |
| ADR-044 | Private Storage buckets `branding-private` and `invoices-private` are authoritative for branding uploads and invoice documents; Storage RLS mirrors affiliate folder isolation. | Approved (2026-11-18) |
| ADR-045 | M09 ingest uses `getIngestStore()` → `SupabaseIntegrationStore` when service-role is configured; `getRuntimeIntegrationStore()` stays memory for admin property accessors. Admin registry/keys/mappings and M03 lead list/detail write/read through service-role with ADR-019 fallback. | Approved (2026-11-18) |
| ADR-049 | Postback configs/logs and tracking-link generations persist via service-role repositories when configured; in-memory lead runtime stores remain ADR-019 fallback. Secrets stay encrypted at rest (`secret_encrypted`) and are never returned on list/read APIs. | Approved (2026-11-18) |
| ADR-050 | A campaign may select one tracking subdomain. Partner clicks count and redirect only when the request host is that active domain; verify probes are not clicks. Campaigns without a domain keep app-host rotator links. | Approved (2026-12-03) |

## Decisions requiring technical confirmation during implementation
- Exact hosting/runtime for the integration API and redirect engine (provider confirmation; ADR-014 is provisional).
- Data retention beyond audit 365-day target, PII minimization and legal requirements.
- Production worker hosting (cron vs dedicated worker process) for `claim_notification_queue_batch` (ADR-014 provisional).
- Whether to approve scheduled report delivery (email/storage) after M08 CSV exports.
- Remaining service-role repositories: rotator/WhatsApp/finance/postback live wiring (parallel PRs; M09/M03 ingest+leads done via ADR-045).
- Optional GREEN-API outbound send + webhook delivery E2E against a sandbox recipient (connection authorized 2026-11-18).
- Optional M08 p95 re-measure under synthetic / larger staging load (baseline pass recorded 2026-11-18).
