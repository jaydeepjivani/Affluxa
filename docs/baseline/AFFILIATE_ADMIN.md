# Affiliate Administration (M02.1)

## Capabilities
Authorized admins (`affiliates.manage`) can:
- Create / update affiliate companies (name, legal name, email, address, contact, external ID, status)
- Activate / suspend / deactivate companies (suspend/deactivate locks linked affiliate profiles; activate does not blanket-reactivate users)
- Maintain **admin-only** internal notes (`affiliate_admin_notes`)
- Invite portal users via Supabase Auth Admin API (service role, server-only)
- Assign a portal password while creating the company (company email + password, 10–128 characters). The login is confirmed in Supabase Auth and is not stored in the audit log
- Set or create the portal password from the affiliate page at any time (`affiliate.password_set`). With no portal user, the company email becomes the login
- Trigger password reset emails for affiliate users

## Authorization
- API and server actions call `requirePermission('affiliates.manage')`.
- Affiliates cannot manage other companies or read internal notes (separate notes table + admin RLS).
- Profile provisioning on invite uses the service-role client; role is forced to `affiliate`.

## Observability
Sensitive actions write `admin_audit_logs` rows:
- `affiliate.create` / `affiliate.update` / `affiliate.status_change`
- `affiliate.invite` / `affiliate.password_reset`

Authenticated admins may INSERT audit rows where `actor_id = auth.uid()` (M02.1 policy).

## Failure handling
- Validation errors return HTTP 400 with explicit messages.
- Missing service role for invite/reset returns HTTP 503 (ops configuration required).
- Duplicate `external_affiliate_id` returns HTTP 409.
- Company email is unique per company site (`hostname`). The same address on another site, such as leads.adafftech.com and crm.adtekneka.com, is allowed and gets its own portal login. Reusing it on the same site returns “An account with that email already exists for this company.” Sign-in uses the site in the address bar and opens that affiliate’s dashboard.

## UI
Admin routes: `/affiliates`, `/affiliates/new`, `/affiliates/[id]`.
