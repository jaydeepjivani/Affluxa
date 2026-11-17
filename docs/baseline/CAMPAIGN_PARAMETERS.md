# Campaign Parameter Configuration (M02.5)

## Capabilities
Admins define named parameter/macro mapping profiles per campaign and destination mappings.

## Reserved / internal protection
`isReservedInternalKey` and macro template checks block role/admin/service/lead/customer/secret/token style keys and macros.

## Canonical tracking params
`click_id`, `affiliate_id`, `campaign_id`, `sub1`–`sub5`, `source`.

## UI / API
- `/campaign-parameters`
- `/api/campaign-parameter-profiles`
- `/api/campaign-parameter-mappings`
