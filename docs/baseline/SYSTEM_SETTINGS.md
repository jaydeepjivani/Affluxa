# System Configuration (M01.5)

## Data model
- `system_settings` singleton (`id = 1`) stores name, tagline, contacts, footer links, timezone/currency/formats, language, theme mode, maintenance mode.
- `system_settings_history` stores prior snapshots for audit/rollback review.
- Updates also write `admin_audit_logs` with action `system_settings.update`.

## API
- `GET /api/system/settings` — requires `admin.access`
- `PUT /api/system/settings` — requires `system.settings.manage`; validates payload server-side

## Defaults
See `DEFAULT_SYSTEM_SETTINGS` in `@affluxa/shared`.

## Security
- Authenticated users may read published settings (RLS SELECT true) for branding consumption.
- Only admins may UPDATE.
- History readable by admins only.
- Footer links must use `https://` URLs.
