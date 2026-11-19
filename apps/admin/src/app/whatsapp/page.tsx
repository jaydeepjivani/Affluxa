import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  EmptyState,
  PageHeader,
} from '@affluxa/ui';
import { APPROVED_WHATSAPP_MACROS } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import {
  getWhatsAppSettings,
  listQueue,
  listRules,
  listTemplates,
} from '@/lib/whatsapp/whatsapp-service';
import { getWhatsAppRuntimeStore } from '@/lib/whatsapp/runtime-store';
import { ClientDataTable } from '@/components/client-data-table';
import {
  createRuleAction,
  createTemplateAction,
  runWorkerAction,
  saveWhatsAppSettingsAction,
  suspendAffiliateAction,
  testWhatsAppConnectionAction,
} from './actions';

export default async function WhatsAppPage() {
  try {
    await requirePermission('whatsapp.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const settings = await getWhatsAppSettings();
  const templates = await listTemplates();
  const rules = await listRules();
  const queue = await listQueue(20);
  const prefs = [...getWhatsAppRuntimeStore().preferences.values()];
  const settingsRow = settings.ok ? settings.value : null;

  return (
    <AdminShell>
      <PageHeader
        title="WhatsApp Notifications"
        description="GREEN-API connection, templates, sold-lead rules, affiliate eligibility and async queue."
      />

      <section style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontFamily: 'var(--affluxa-font-display)' }}>
          Provider connection
        </h2>
        <p style={{ opacity: 0.8 }}>
          API tokens are encrypted server-side. Point GREEN-API at the Affluxa
          webhook URL with an Authorization header (webhookUrlToken) — do not use
          a GREEN_API_WEBHOOK_SECRET env var.
        </p>
        <form
          action={saveWhatsAppSettingsAction}
          style={{
            display: 'grid',
            gap: '0.75rem',
            maxWidth: '36rem',
            marginTop: '1rem',
          }}
        >
          <label>
            Instance ID
            <input
              name="instance_id"
              defaultValue={settingsRow?.instance_id ?? ''}
              required
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label>
            API URL
            <input
              name="api_url"
              defaultValue={settingsRow?.api_url ?? 'https://api.green-api.com'}
              required
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label>
            API token {settingsRow?.has_token ? `(saved …${settingsRow.token_last4})` : ''}
            <input
              name="api_token"
              type="password"
              autoComplete="off"
              placeholder={settingsRow?.has_token ? 'Leave blank to keep existing' : ''}
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
          </label>
          <label>
            Webhook authorization token{' '}
            {settingsRow?.has_webhook_secret ? '(configured)' : ''}
            <input
              name="webhook_secret"
              type="password"
              autoComplete="off"
              placeholder={
                settingsRow?.has_webhook_secret
                  ? 'Leave blank to keep existing'
                  : 'Same value as GREEN-API webhookUrlToken'
              }
              style={{ display: 'block', width: '100%', marginTop: '0.25rem' }}
            />
            <span style={{ display: 'block', marginTop: '0.35rem', opacity: 0.75, fontSize: '0.9rem' }}>
              GREEN-API sends this as the <code>Authorization</code> header to{' '}
              <code>/api/webhooks/green-api</code>. Do not use a separate env named
              GREEN_API_WEBHOOK_SECRET.
            </span>
          </label>
          <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <input
              type="checkbox"
              name="is_enabled"
              defaultChecked={settingsRow?.is_enabled ?? false}
            />
            Enable outbound sends
          </label>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Button type="submit">Save settings</Button>
            <Button formAction={testWhatsAppConnectionAction} type="submit">
              Test connection
            </Button>
            <Button formAction={runWorkerAction} type="submit">
              Run worker tick
            </Button>
          </div>
        </form>
        {settingsRow ? (
          <p style={{ marginTop: '0.75rem', opacity: 0.85 }}>
            Status: {settingsRow.connection_status}
            {settingsRow.last_tested_at
              ? ` · last tested ${settingsRow.last_tested_at}`
              : ''}
            {settingsRow.last_error_redacted
              ? ` · ${settingsRow.last_error_redacted}`
              : ''}
          </p>
        ) : null}
      </section>

      <section style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontFamily: 'var(--affluxa-font-display)' }}>Templates</h2>
        <p style={{ opacity: 0.8 }}>
          Approved macros: {APPROVED_WHATSAPP_MACROS.map((m) => `{${m}}`).join(', ')}.
          Unknown macros are rejected. Customer PII macros are not available.
        </p>
        <form
          action={createTemplateAction}
          style={{
            display: 'grid',
            gap: '0.75rem',
            maxWidth: '40rem',
            margin: '1rem 0',
          }}
        >
          <label>
            Name
            <input name="name" required style={{ display: 'block', width: '100%' }} />
          </label>
          <input type="hidden" name="event_type" value="lead.sold" />
          <label>
            Body
            <textarea
              name="body"
              required
              rows={3}
              style={{ display: 'block', width: '100%' }}
              defaultValue="Lead {external_lead_id} sold for {payout} {currency}."
            />
          </label>
          <label>
            Status
            <select name="status" defaultValue="active">
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <Button type="submit">Create template</Button>
        </form>
        {!templates.ok || templates.value.length === 0 ? (
          <EmptyState
            title="No templates"
            detail="Create an active sold-lead template before enabling rules."
          />
        ) : (
          <ClientDataTable
            caption="Notification templates"
            headers={['Name', 'Event', 'Version', 'Status']}
            rows={templates.value.map((tpl) => ({
              id: tpl.id,
              searchText: `${tpl.name} ${tpl.event_type} ${tpl.status}`,
              cells: [tpl.name, tpl.event_type, tpl.version, tpl.status],
            }))}
          />
        )}
      </section>

      <section style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontFamily: 'var(--affluxa-font-display)' }}>Rules</h2>
        <form
          action={createRuleAction}
          style={{
            display: 'grid',
            gap: '0.75rem',
            maxWidth: '40rem',
            margin: '1rem 0',
          }}
        >
          <label>
            Name
            <input name="name" required style={{ display: 'block', width: '100%' }} />
          </label>
          <input type="hidden" name="event_type" value="lead.sold" />
          <label>
            Template ID
            <select name="template_id" required defaultValue="">
              <option value="" disabled>
                Select template
              </option>
              {(templates.ok ? templates.value : []).map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name} ({tpl.status})
                </option>
              ))}
            </select>
          </label>
          <label>
            Campaign IDs (optional, comma-separated)
            <input name="campaign_ids" style={{ display: 'block', width: '100%' }} />
          </label>
          <label style={{ display: 'flex', gap: '0.5rem' }}>
            <input type="checkbox" name="enabled" defaultChecked /> Enabled
          </label>
          <label style={{ display: 'flex', gap: '0.5rem' }}>
            <input type="checkbox" name="require_opt_in" defaultChecked /> Require
            opt-in
          </label>
          <label style={{ display: 'flex', gap: '0.5rem' }}>
            <input type="checkbox" name="require_verified" defaultChecked /> Require
            verified number
          </label>
          <Button type="submit">Create rule</Button>
        </form>
        {!rules.ok || rules.value.length === 0 ? (
          <EmptyState title="No rules" detail="Add a sold-lead rule to start enqueue sends." />
        ) : (
          <ClientDataTable
            caption="Notification rules"
            headers={['Name', 'Event', 'Enabled', 'Template']}
            rows={rules.value.map((rule) => ({
              id: rule.id,
              searchText: `${rule.name} ${rule.event_type} ${rule.template_id}`,
              cells: [
                rule.name,
                rule.event_type,
                rule.enabled ? 'yes' : 'no',
                rule.template_id,
              ],
            }))}
          />
        )}
      </section>

      <section style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontFamily: 'var(--affluxa-font-display)' }}>
          Affiliate preference overrides
        </h2>
        <form
          action={suspendAffiliateAction}
          style={{
            display: 'grid',
            gap: '0.75rem',
            maxWidth: '36rem',
            marginBottom: '1rem',
          }}
        >
          <label>
            Affiliate ID
            <input
              name="affiliate_id"
              required
              style={{ display: 'block', width: '100%' }}
            />
          </label>
          <label>
            Verification status
            <select name="verification_status" defaultValue="verified">
              <option value="unverified">Unverified</option>
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
            </select>
          </label>
          <label style={{ display: 'flex', gap: '0.5rem' }}>
            <input type="checkbox" name="admin_suspended" /> Admin suspended
          </label>
          <label>
            Suspension reason
            <input
              name="admin_suspension_reason"
              style={{ display: 'block', width: '100%' }}
            />
          </label>
          <Button type="submit">Save affiliate override</Button>
        </form>
        {prefs.length === 0 ? (
          <EmptyState
            title="No preference rows loaded"
            detail="Affiliate self-service prefs come from M05; admin overrides are stored here."
          />
        ) : (
          <ClientDataTable
            caption="Affiliate WhatsApp preferences"
            headers={['Affiliate', 'Enabled', 'Verified', 'Suspended', 'Number']}
            rows={prefs.map((row) => ({
              id: row.affiliate_id,
              searchText: `${row.affiliate_id} ${row.verification_status}`,
              cells: [
                row.affiliate_id,
                row.whatsapp_enabled ? 'yes' : 'no',
                row.verification_status,
                row.admin_suspended ? 'yes' : 'no',
                row.whatsapp_number
                  ? `***${row.whatsapp_number.slice(-4)}`
                  : '—',
              ],
            }))}
          />
        )}
      </section>

      <section>
        <h2 style={{ fontFamily: 'var(--affluxa-font-display)' }}>Queue</h2>
        <p style={{ opacity: 0.8 }}>
          Sold events enqueue once. Worker retries with backoff; provider outages never
          block CI4 ingest.
        </p>
        {queue.value.length === 0 ? (
          <EmptyState title="Queue empty" detail="Sold lead events appear here once." />
        ) : (
          <ClientDataTable
            caption="Notification queue"
            headers={[
              'External lead',
              'Affiliate',
              'Status',
              'Delivery',
              'Attempts',
              'Provider msg',
            ]}
            rows={queue.value.map((item) => ({
              id: item.id,
              searchText: `${item.external_lead_id} ${item.affiliate_id ?? ''} ${item.status} ${item.delivery_status}`,
              cells: [
                item.external_lead_id,
                item.affiliate_id ?? '—',
                item.status,
                item.delivery_status,
                item.attempts,
                item.provider_message_id ?? '—',
              ],
            }))}
          />
        )}
      </section>
    </AdminShell>
  );
}
