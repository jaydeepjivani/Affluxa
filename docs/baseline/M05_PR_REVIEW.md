# M05 PR Review — Independent Assessment

- PR: https://github.com/jaydeepjivani/Affluxa/pull/24
- Branch: `cursor/m05-affiliate-portal-643b`
- Reviewer role: Independent senior engineer (automated Stage 4)
- Date: 2026-11-17 (Asia/Calcutta)

## Findings

| ID | Severity | Title | Status |
|---|---|---|---|
| F1 | Critical | `secret_encrypted` readable via affiliate SELECT on `postback_configs` | Resolved — column SELECT revoked |
| F2 | Critical | Notification INSERT can self-verify | Resolved — trigger + WITH CHECK |
| F3 | High | Rotator `notes`/admin fields readable via RLS SELECT * | Resolved — safe RPC; table policies dropped |
| F4 | High | Postback create/update missing assignment check | Resolved — assignment gate |
| F5 | High | Password change false-success stub | Resolved — Auth update or 503 |
| F6 | High | Dashboard RPC unused (memory-only path) | Resolved — RPC first, memory fallback |
| F7 | High | Expo BFF lacks Bearer token auth | Resolved — Bearer + cookie |
| F8 | Medium | Notification delivery UUID-prefix scoping | Resolved — `affiliate_id` filter |
| F9 | Medium | Client-controlled tracking `base_url` | Resolved — allowlisted bases only |
| F10 | Medium | Suspended company not gated at session | Resolved — company status check |
| F11 | Medium | Unauthenticated `/api/*` HTML redirect | Resolved — JSON 401; Bearer passthrough |
| F12 | Medium | Privacy test gaps for RLS column exposure | Resolved — hardening assertions |
| F13 | Low | Weekly bounds JS vs SQL drift | Resolved — aligned windows |
| F14 | Low | Unnecessary `GRANT UPDATE` on invoices | Resolved — revoked |

## Resolution
Hardening migration `20261117150100_m05_affiliate_portal_hardening.sql` plus service/auth/middleware/regression test updates on the same PR branch.
