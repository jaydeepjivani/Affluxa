# Data Security and Permission Matrix

## Access matrix
| Resource | Admin | Affiliate |
|---|---|---|
| Individual leads / customer details / dynamic fields | Authorized full access | No access |
| Dashboard aggregates | All | Own only |
| Campaigns | All | Assigned campaign metadata only |
| Tracking links | All | Own generated links |
| Rotator configuration | All | No |
| Postback settings/logs | All, subject to role | Own only |
| WhatsApp global config/templates | All, subject to role | No |
| WhatsApp preferences/history | All | Own preferences and limited own history |
| Invoices/payments | All | Own only |
| Integration credentials/logs | Restricted admin | No |
| System configuration | Authorized admin | No |
| Audit logs | Restricted admin | No |

## Required controls
- Enforce RLS and backend authorization; UI hiding is not security.
- Derive affiliate identity from authenticated session, never trust a client-supplied affiliate ID.
- Test cross-affiliate IDOR scenarios.
- Never return lead fields/customer data through affiliate APIs, exports, logs or error messages.
- Keep privileged keys server-side.
- Rotate/revoke integration credentials.
- Store invoice documents privately.
- Validate upload type, size and content; use malware scanning where available.
- Validate redirect destination schemes/hosts and prevent open redirects/SSRF.
- Redact secrets and sensitive PII in logs.
- Audit role changes, payout changes, invoice actions, rotator edits, credential changes and system configuration changes.
- Define data retention and deletion policy with legal/business owners.
