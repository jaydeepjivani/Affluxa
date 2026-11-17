# M01 — Platform Foundation & System Configuration

## Objective
Establish the shared application foundation, identity/permissions, database conventions and admin-controlled white-label branding.

## Dependencies
Repository baseline; Supabase project/environment access. Coordinate early data contracts with M09.

## Scope and tasks

### M01.1 — Repository discovery and technical baseline
**Description:** Inspect repository, document stack, conventions, current code, deployment assumptions, environment variables and existing tests. Do not overwrite user work.

**Acceptance criteria:**
- Architecture baseline and setup report committed; risks/open questions recorded.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M01.2 — Supabase environment and schema foundation
**Description:** Configure environments, migration workflow, core schemas, UUID conventions, indexes, constraints and seed strategy. No production secrets committed.

**Acceptance criteria:**
- Repeatable migrations apply cleanly; rollback/forward strategy documented.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M01.3 — Authentication and session lifecycle
**Description:** Implement Supabase Auth integration, login/logout, password reset, session refresh and protected routes/screens for admin and affiliate.

**Acceptance criteria:**
- Unauthenticated access blocked; session lifecycle tested.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M01.4 — Roles, permissions and RLS foundation
**Description:** Define admin/affiliate roles and permission model; implement RLS and server-side checks; test cross-affiliate isolation.

**Acceptance criteria:**
- Affiliate A cannot read Affiliate B data; client cannot escalate role.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M01.5 — System configuration data model and APIs
**Description:** Persist system name, tagline, support contacts, footer links, timezone, currency, formats, language, theme and maintenance mode.

**Acceptance criteria:**
- Validated server-side settings API; defaults and audit behavior documented.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M01.6 — Branding assets and theme engine
**Description:** Upload/manage login, navigation, light/dark, email logos, favicon, default avatar; primary/secondary/accent colors and preview/publish/reset.

**Acceptance criteria:**
- Both apps consume published branding; asset validation/private rules tested.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M01.7 — Global layout and reusable UI foundation
**Description:** Create shared design tokens, responsive shells, navigation primitives, forms, tables, dialogs, loading/error/empty states.

**Acceptance criteria:**
- Consistent accessible foundation; smoke tests/build pass.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

### M01.8 — Foundation security and closeout
**Description:** Security review, RLS tests, secret handling, config audit, docs and tracker closeout.

**Acceptance criteria:**
- No unresolved high/critical findings; setup runbook complete.
- Relevant automated tests and documentation are included.
- Authorization, privacy, failure handling and observability are addressed where applicable.
- Changes are limited to this task and approved dependencies.

## Module-level acceptance
- Every listed task is complete with evidence.
- No unresolved Critical/High findings; no unresolved Medium findings unless explicitly accepted and documented.
- Required CI checks and regression tests pass.
- Tracker and decision log are accurate.
- PR is ready for authorized merge; do not claim merged unless GitHub confirms it.
