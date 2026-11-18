# AFFLUXA Setup Runbook (M01 Foundation)

## Prerequisites
- Node.js 20+
- pnpm 10+
- Supabase project (or Docker + Supabase CLI for local)
- No production secrets in git

## Install
```bash
pnpm install
cp .env.example .env.local
cp apps/admin/.env.example apps/admin/.env.local
cp apps/affiliate/.env.example apps/affiliate/.env.local
# Fill anon URL/key; keep SUPABASE_SERVICE_ROLE_KEY server-only
```

## Database
```bash
npx supabase start          # requires Docker
npx supabase db reset       # applies migrations + seed
# or: npx supabase db push  # linked remote staging
```

## Verify
```bash
pnpm test
pnpm typecheck
pnpm --filter admin build
pnpm --filter admin dev
```

## Security checklist (foundation)
- [ ] Service role key only in server env / secret store
- [ ] RLS enabled on identity, settings, branding, lead stub tables
- [ ] Affiliate cannot access `/leads` nav or `lead_projections`
- [ ] Auth middleware blocks unauthenticated admin routes
- [ ] Branding/settings updates audited

## Incident / rollback
- Prefer forward-fix migrations in shared envs
- Local emergency rollback notes: `docs/baseline/MIGRATION_STRATEGY.md`
- Rotate compromised anon/service keys in Supabase dashboard; never commit replacements

## Live staging verification
```bash
# After secrets are in .env / Cursor secret store:
pnpm live:verify
# Evidence: docs/baseline/LIVE_VERIFICATION_EVIDENCE.json
```
Release gate board: `docs/baseline/RELEASE_GATES.md`.

## Remaining environmental blockers
See `tracking/BLOCKERS.md` — credential/migration blockers resolved 2026-11-18; remaining items are memory-store repository wiring and optional GREEN-API sandbox.
