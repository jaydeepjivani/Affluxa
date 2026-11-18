# Authentication & Session Lifecycle (M01.3)

## Admin (Next.js)
- Supabase Auth email/password via `@supabase/ssr`
- Middleware refreshes cookies and redirects unauthenticated users away from protected routes
- Public routes: `/login`, `/reset-password`, `/auth/callback`
- Server actions: sign-in, sign-out, password reset request, password update
- `requireAdminSession()` enforces authenticated **admin/super_admin** active profiles

## Affiliate (Expo portal — M05)
- Session gate in `apps/affiliate/src/lib/session.ts` allows only active `affiliate` roles with `affiliate_id`
- Admins are rejected from the affiliate surface
- Public routes: `/login`, `/reset-password`
- Authenticated routing via `resolveAffiliateRoute` + `AffiliateShell` (Dashboard, Postbacks, Links, Notifications, Invoices, Profile)
- BFF auth: `requireAffiliateSession()` / `requireAffiliatePermission()` on `/api/affiliate/*`

## Failure handling
- Missing Supabase env redirects admin users to login with a controlled error
- Auth errors return generic messages (no user enumeration beyond reset acknowledgment copy)
- Inactive / wrong-role users cannot enter admin dashboard

## Observability
- Prefer correlating auth failures with request path in server logs (no passwords/tokens)
- Do not log service-role keys or access tokens

## Live E2E status
Blocked without Supabase project credentials and Docker/local Auth (see `tracking/BLOCKERS.md`). Unit/route-guard tests cover unauthenticated path rules.
