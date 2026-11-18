# Closeout — M05 Affiliate Portal

- Module: M05
- Tasks: M05.1–M05.8
- PR: https://github.com/jaydeepjivani/Affluxa/pull/24
- Final status: Closed — Merged
- Closeout date: 2026-11-17 (Asia/Calcutta)
- Merged: https://github.com/jaydeepjivani/Affluxa/pull/24 (confirmed on main)

## Delivered
- Expo-native affiliate shell, routing, screens, Bearer-capable API client
- Session-scoped `/api/affiliate/*` BFF (dashboard, links, postbacks, notifications, invoices, profile)
- Aggregate-only metrics (shared + SECURITY DEFINER RPC)
- Own-row RLS + hardening (`secret_encrypted` revoke, notification insert guards, safe rotator RPC)
- Notification/invoice stubs coordinated with M06/M07
- Independent review + finding resolution (`docs/baseline/M05_PR_REVIEW.md`)
- ADRs 028–030; baseline `docs/baseline/AFFILIATE_PORTAL.md`

## Module acceptance
- All listed tasks implemented with automated evidence
- No unresolved Critical/High/Medium code findings
- Required local checks pass (`test`, `typecheck`, `build`)
- Tracker/decision log updated
- Module marked **Closed**; PR #24 merged on main (GitHub-confirmed)

## Remaining actions
1. Live Supabase Auth/RLS/E2E and migration apply when credentials/Docker available (`tracking/BLOCKERS.md`)
