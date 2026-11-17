# AFFLUXA — Phase Kickoff Guide

Run one module at a time; never implement an entire module in one PR.

1. **M01 Foundation:** repository setup, Supabase, auth, roles, RLS, shared conventions, system branding/settings, audit.
2. **M02 Admin:** affiliates, campaigns, assignments, landing pages, parameter mappings.
3. **M09 Integration:** credentials, HMAC, contracts, mapping, idempotent ingestion, lifecycle events, logs, CI4 transactional outbox and retries. Coordinate lead schema with M03.
4. **M03 Lead & Tracking:** admin lead records, dynamic fields, history, tracking links, postbacks.
5. **M04 Rotator:** destinations, macros, weights, global accepted caps, timezone, atomic reservation, fallback, attribution and conversion idempotency.
6. **M05 Affiliate:** aggregate-only dashboard, own links/postbacks, notifications preferences, invoices, profile; no lead detail.
7. **M06 WhatsApp:** verify current GREEN-API docs, credentials, templates, macros, opt-in, sold-event queue, retries, callbacks, logs.
8. **M07 Finance:** invoice generation, upload, approval, payment, reconciliation; confirm tax/currency rules.
9. **M08 Reporting:** metric dictionary, reports, exports, audit, performance, monitoring and release readiness.

For each task use Implementation → Review → Closeout prompts. A phase is complete only when acceptance criteria, tests, security, migrations, docs, monitoring and closeout are complete.
