# Architecture, Data Ownership & Boundaries

## System boundaries
| Area | Authority |
|---|---|
| Lead submission, validation, buyer distribution, existing business rules | Existing CI4 |
| Synchronized lead records and portal reporting | AFFLUXA Supabase |
| Portal auth and roles | Supabase Auth + application authorization |
| Affiliate/campaign/rotator portal configuration | AFFLUXA, subject to confirmed ownership |
| WhatsApp delivery | AFFLUXA worker + GREEN-API |
| Invoice/payment workflow | AFFLUXA, reconciled to authoritative payout data |

## Event flow
1. CI4 commits its lead transaction.
2. CI4 writes an outbox event in the same transaction.
3. Background worker sends signed event to AFFLUXA.
4. AFFLUXA authenticates, validates, deduplicates and maps.
5. Lead snapshot and event are stored in Supabase.
6. Accepted event updates rotator cap exactly once.
7. Sold event queues WhatsApp notification exactly once.
8. Admin and affiliate reporting read permitted data.

## Critical rotator boundary
A rotator cap is global per destination, shared across affiliates/campaigns. It counts accepted leads only and resets in the rotator timezone. A hard cap requires atomic reservation/check integrated into CI4 acceptance. Choose and document either synchronous reservation before final acceptance or a reservation-token/commit/release protocol. Do not claim hard-cap enforcement if counting is only delayed/asynchronous.

## Security
- HMAC integration signing secret and GREEN-API credentials server-side.
- No service-role key in browser/mobile.
- Affiliate APIs/views cannot expose lead rows, dynamic fields, customer PII or raw payloads.
- Default-deny RLS and server-side authorization.
- Private invoice storage with ownership checks.
- Redirect host allowlisting; prevent open redirects.
- Redact PII/secrets in logs.
- Audit sensitive admin changes.

## Environment topology
Separate development, staging and production credentials, Supabase projects/buckets and provider instances where possible. Never commit secrets or use production PII in development without explicit safeguards.
