# AFFLUXA Architecture

## Logical components
1. Next.js Admin application.
2. React Native/Expo Affiliate application.
3. Supabase PostgreSQL/Auth/Storage.
4. Server-side AFFLUXA API and integration endpoints.
5. Existing CI4 lead exchange and its transactional outbox worker.
6. Rotator redirect/selection service.
7. Background workers for notifications, retries and reporting jobs.
8. GREEN-API provider integration.

## Authority boundaries
- CI4 remains authoritative for existing lead submission, validation, distribution and business rules.
- AFFLUXA stores synchronized lead/reporting records and its own portal/configuration data.
- Do not create a second lead acceptance engine in AFFLUXA.
- For accepted events, ensure CI4 and AFFLUXA agree on the event ID, external lead ID, accepted timestamp and rotator attribution.
- AFFLUXA should not independently infer accepted status from a click or form visit.

## Data flow
CI4 transaction -> CI4 outbox event -> authenticated integration API -> validation/mapping/idempotency -> Supabase transaction -> downstream analytics/notification/rotator counters.
Affiliate clients call restricted application APIs/views; they do not query unrestricted lead tables.

## Suggested schemas / table groups
Names are proposals; inspect repository conventions before finalizing.
- Identity: profiles, affiliate_companies, roles/permissions.
- Commercial: campaigns, affiliate_campaigns, landing_pages.
- Tracking: tracking_configs, tracking_clicks, postback_configs, postback_logs.
- Leads: leads, lead_status_history, lead_filter_logs, lead_payouts.
- Rotator: rotators, rotator_destinations, rotator_destination_params, rotator_clicks, rotator_conversions, rotator_daily_stats, rotator_campaigns, rotator_audit_logs.
- Integrations: integrations, integration_api_keys (or secure secret reference), integration_field_mappings, integration_request_logs, integration_events.
- WhatsApp: whatsapp_settings (secret references only), affiliate_notification_settings, notification_templates, notification_macros, notification_rules, notification_queue, notification_logs, notification_status_history.
- Finance: invoices, invoice_documents, payments.
- Governance: system_settings, system_assets, admin_audit_logs.

## Important constraints
- Use UUID/internal primary keys and retain external CI4 identifiers.
- Unique `(source_integration_id, external_lead_id)` for synchronized lead identity.
- Unique event ID per integration for idempotency.
- Unique `(rotator_id, destination_id, business_date)` for daily destination counters.
- Unique conversion/event key to prevent duplicate cap increments.
- Use transactions/atomic RPC for capacity reservation and counter changes.
- Use JSONB for dynamic lead fields and tracking metadata, with controlled validation and indexing.
- Store secrets in a secret manager or encrypted server-side storage; never return them after creation.
- Use private storage buckets and signed access for invoices.
- RLS must be tested with real affiliate identities, not only admin service credentials.

## API boundaries
All privileged writes and external integrations run server-side. Public client apps must never possess Supabase service-role keys, GREEN-API tokens or CI4 integration secrets.

## Deployment
Document separate environments, migrations, secrets, domains, CORS, webhook URLs, backups, monitoring and rollback. Do not assume a provider/runtime until repository and deployment constraints are inspected.
