# Data Model & Security Blueprint

Logical inventory only. Inspect current repository and existing schemas before migrations.

## Suggested tables
Identity/settings: `profiles`, `affiliate_companies`, `system_settings`, `system_assets`, `system_setting_history`.
Campaigns: `affiliates`, `campaigns`, `affiliate_campaigns`, `landing_pages`, `campaign_parameter_mappings`.
Leads/tracking: `leads`, `lead_status_history`, `lead_payout_history`, `tracking_links`, `tracking_clicks`, `postback_configs`, `postback_logs`.
Rotator: `rotators`, `rotator_destinations`, `rotator_destination_params`, `rotator_campaigns`, `rotator_clicks`, `rotator_conversions`, `rotator_daily_stats`, `rotator_audit_logs`.
Integration: `integrations`, `integration_credentials`, `integration_field_mappings`, `integration_requests`, `integration_events`, `integration_event_attempts`.
WhatsApp: `whatsapp_settings`, `affiliate_notification_settings`, `notification_templates`, `notification_macros`, `notification_rules`, `notification_queue`, `notification_logs`, `notification_status_history`.
Finance/audit: `invoices`, `invoice_documents`, `payments`, `admin_audit_logs`.

## Lead data
Suggested fields: internal UUID; source integration; external lead ID; affiliate/campaign references; status; region/country; payout/currency; tracking JSONB; dynamic lead_fields JSONB; metadata JSONB; source event timestamps; sync timestamps.
Unique `(source_integration_id, external_lead_id)`.
Keep campaign-specific lead fields in JSONB; do not create SQL columns per dynamic field.

## Rotator daily stats
Unique `(rotator_id, destination_id, business_date)`. Store accepted count and reservations separately if using reservation protocol. Use transaction/atomic update. Idempotency key per conversion event. Retain original click/destination attribution.

## Integration events
Unique `(integration_id, event_id)`. Track event type, occurred_at, received_at, status, attempts and errors. Use source sequence/version where available to prevent stale event overwrite.

## RLS
- Default deny.
- Affiliate data scoped to authenticated affiliate mapping.
- Affiliate cannot select individual `leads`, raw payloads or dynamic fields.
- Provide only affiliate-safe aggregate views/functions.
- Affiliate can access only own links, postbacks, notifications, invoices and documents.
- Admin-only credentials, templates, rotator configuration and integration logs.
- Private invoice bucket with ownership policies.
- UI hiding is not authorization.

## Sensitive data
Minimize stored PII; restrict dynamic lead fields to admin server paths. Redact PII/secrets in logs. Encrypt secrets at rest. Define retention/deletion/backup before production. Do not include customer fields in WhatsApp by default.

## Suggested indexes
Unique lead source+external ID; leads by affiliate/date, campaign/status/date and status/date; status history by lead/time; integration events by source/event and status/time; rotator daily stats composite unique; clicks by click ID; notification queue by status/scheduled time; invoices by affiliate/period; postback logs by affiliate/time. Add JSONB indexes only for demonstrated query patterns.
