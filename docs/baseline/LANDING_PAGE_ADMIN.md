# Landing Page Registry (M02.3)

## Capabilities
Admins (`campaigns.manage`) manage landing page records with:
- campaign association (required FK)
- label, destination URL, status (`draft|approved|disabled|unhealthy`)
- labels and health metadata (`unknown|healthy|degraded|down`)

## Destination validation
`validateDestinationUrl` enforces:
- absolute **https** URLs only
- no embedded credentials
- no localhost / private / link-local hosts (SSRF/open-redirect hardening)

Assignable destinations (`isAssignableLandingPage`) require `status=approved` and `health_status != down`.

## Authorization
Admin-only RLS on `landing_pages`. Mutations audited.

## UI
`/landing-pages`, `/landing-pages/new`, `/landing-pages/[id]`
