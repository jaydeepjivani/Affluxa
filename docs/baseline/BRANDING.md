# Branding Assets & Theme Engine (M01.6)

## Theme
`branding_theme` singleton stores draft/published color tokens. Admin API:
- `GET /api/system/branding`
- `PUT /api/system/branding` with `action`: `save` | `publish` | `reset`

Both admin and affiliate clients map published colors through `themeToCssVariables()`.

## Assets
`system_assets` metadata for login/nav/light/dark/email logos, favicon, default avatar.
- Allowed types: png/jpeg/webp/svg/ico
- Max size: 5MB
- `is_private = true` by default; binaries in private bucket `branding-private`
- Metadata registration via `POST /api/system/branding`

## Security
- Branding manage permission required for writes
- Asset validation server-side
- Branding changes never alter authorization/business rules (ADR-009)
