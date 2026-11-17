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

## Decisions requiring technical confirmation during implementation
- Final canonical status vocabulary and mapping from CI4.
- Final currency precision and payout ledger semantics.
- Exact hosting/runtime for the integration API and redirect engine (provider confirmation; ADR-014 is provisional).
- GREEN-API webhook authentication and supported delivery status semantics.
- Data retention, PII minimization and legal requirements.
- Whether affiliate postback configuration is editable by affiliate or admin-only per campaign.
- Supabase project credentials / staging access for live migration and Auth E2E verification.
