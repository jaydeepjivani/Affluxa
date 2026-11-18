# M06 PR Review — #26

Independent review of `cursor/m06-whatsapp-notification-system-c2be`.

## Findings

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| F1 | High | `claim_notification_queue_batch` / enqueue RPCs revoked from PUBLIC without `GRANT EXECUTE` to `service_role` | Granted EXECUTE to `service_role` |
| F2 | High | Claimed `processing` rows never reclaimed after worker crash | Stale-lock reclaim (>15m) in SQL + `WhatsAppMemoryStore.claimBatch` |
| F3 | Medium | GREEN-API terminal statuses (`noAccount`, `notInGroup`, `suspended`, …) unmapped → stuck `accepted` | Mapped to `failed` in `mapGreenApiWebhookStatus` |
| F4 | Medium | Affiliate SELECT policy on raw `notification_logs` could expose request/response payloads | Removed affiliate raw-log policy; M05 summaries remain the affiliate path |
| F5 | Medium | Admin tables lacked write policies/grants for settings/templates/rules | Admin ALL policies + INSERT/UPDATE grants |
| F6 | Low | Review/docs needed for ops of grants + stale reclaim | Updated `docs/baseline/WHATSAPP.md` |

## Outcome
All Critical/High/Medium findings resolved with regression tests. No unresolved actionable findings remain.
