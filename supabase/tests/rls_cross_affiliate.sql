-- Manual/CI SQL scenarios for M01.4 (run against a seeded Supabase DB).
-- Requires two affiliate auth users with profiles bound to different companies.
-- Automated live runner: `pnpm live:verify` (see docs/baseline/LIVE_VERIFICATION.md).

-- Scenario A: Affiliate A cannot read Affiliate B company
-- SET request.jwt.claim.sub = '<affiliate-a-user-id>';
-- SELECT * FROM affiliate_companies; -- expect only company A

-- Scenario B: Affiliate A cannot escalate role via UPDATE
-- UPDATE profiles SET role = 'admin' WHERE id = auth.uid(); -- expect failure / no change under WITH CHECK

-- Scenario C: Affiliate cannot SELECT lead_projections
-- SELECT * FROM lead_projections; -- expect 0 rows / policy deny

-- Scenario D: Admin can SELECT lead_projections and both companies
-- SET request.jwt.claim.sub = '<admin-user-id>';
-- SELECT count(*) FROM lead_projections;
-- SELECT count(*) FROM affiliate_companies;
