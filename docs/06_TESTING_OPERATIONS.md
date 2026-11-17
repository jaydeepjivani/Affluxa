# Testing, Release and Operations

## Required test layers
- Unit tests for business rules, mapping, macro rendering, status transitions and metric calculations.
- Integration tests for Supabase transactions, API auth, CI4 events, GREEN-API adapter and storage access.
- RLS tests using multiple affiliate identities.
- API contract tests including malformed payloads, duplicates, stale events and replay attempts.
- Concurrency tests for rotator caps and idempotent conversion handling.
- End-to-end tests for admin and affiliate workflows.
- Regression tests for existing CI4 lead processing.
- Build, lint, typecheck and migration validation.

## Rotator acceptance tests
1. Destination cap reached -> excluded.
2. Remaining weights normalized.
3. All regular destinations capped -> fallback selected.
4. Global counter shared across affiliates.
5. Simultaneous accepted events cannot exceed cap.
6. Duplicate accepted event increments once.
7. Rejected event does not increment.
8. Sold event does not increment accepted cap again.
9. New business date resets eligible counters according to timezone.
10. Late conversion preserves original destination attribution.

## WhatsApp acceptance tests
- Affiliate opt-in and admin suspension precedence.
- Sold event creates one queue item.
- Retry does not duplicate message.
- Provider accepted vs delivered/read states distinguished.
- Provider outage does not block lead flow.
- Secrets and PII redacted in logs.

## Finance acceptance tests
- Monthly period boundaries and timezone.
- Payout reconciliation to authoritative ledger.
- Affiliate can access only own invoices/documents.
- Approval/rejection/payment actions audited.
- Currency precision and rounding rules explicit.

## Operational runbooks
Document environment variables, migrations, backups, restore test, monitoring, queue retry/dead-letter handling, API key rotation, GREEN-API disconnection, incident response and rollback.
