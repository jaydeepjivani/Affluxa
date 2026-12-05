import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  QUEUE_STATUSES,
  effectiveWhatsAppOptIn,
  type AffiliateNotificationSettings,
  type NotificationQueueItem,
  type NotificationRule,
  type NotificationTemplate,
  type WhatsAppSettingsPublic,
} from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { getWhatsAppSettings, listQueue, listRules, listTemplates } from '@/lib/whatsapp/whatsapp-service';
import { getWhatsAppRuntimeStore } from '@/lib/whatsapp/runtime-store';
import { loadAssignmentRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { resolvePartnerScope, retainAffiliateRows } from '@/lib/affiliates/partner-scope';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { SKIP_REASONS, outcomeLabel } from '@/lib/whatsapp/notification-log-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { CopyButton } from '@/components/copy-button';
import {
  AffiliateOverrides,
  QueueTable,
  RuleForm,
  TemplateForm,
  WhatsAppTabs,
  type HealthItem,
  type PrefRow,
  type QueueRow,
} from '@/components/whatsapp-admin';
import {
  createRuleAction,
  createTemplateAction,
  runWorkerAction,
  saveWhatsAppSettingsAction,
  suspendAffiliateAction,
  testWhatsAppConnectionAction,
} from './actions';
import ui from '../clear-ui.module.css';
import styles from './messaging.module.css';

type Query = { error?: string; saved?: string; tested?: string; worker?: string };
type SearchParams = Promise<Query>;
type Ref = { id: string; name: string };
type Action = (formData: FormData) => Promise<void>;

const SAVED_TEXT: Record<string, string> = {
  settings: 'WhatsApp settings saved.',
  template: 'Template created.',
  rule: 'Rule created.',
  affiliate: 'Affiliate override saved.',
};
const SAVED_TAB: Record<string, string> = { settings: 'connection', template: 'templates', rule: 'rules', affiliate: 'affiliates' };
const CONNECTION_TONE: Record<string, string> = { connected: 'tone-active', disconnected: 'tone-paused', error: 'tone-bad', unknown: 'tone-archived' };

export default async function WhatsAppPage({ searchParams }: { searchParams: SearchParams }) {
  let profile;
  try {
    profile = await requirePermission('whatsapp.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const query = await searchParams;
  const [settings, templates, rules, queue, refs, locale] = await Promise.all([
    getWhatsAppSettings(),
    listTemplates(),
    listRules(),
    listQueue(20),
    loadAssignmentRefs().catch(() => null),
    loadAdminLocale(),
  ]);
  const prefs = retainAffiliateRows(
    await resolvePartnerScope(),
    [...getWhatsAppRuntimeStore().preferences.values()],
    (row) => row.affiliate_id,
  );

  return (
    <WhatsAppScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      query={query}
      settings={settings.ok ? settings.value : null}
      templates={templates.ok ? templates.value : []}
      rules={rules.ok ? rules.value : []}
      queue={queue.value}
      prefs={prefs}
      affiliates={refs ? refs.affiliates.map(({ id, name }) => ({ id, name })) : []}
      campaigns={refs && refs.campaigns.ok ? refs.campaigns.value.map(({ id, name }) => ({ id, name })) : []}
      actions={{
        saveSettings: saveWhatsAppSettingsAction,
        test: testWhatsAppConnectionAction,
        worker: runWorkerAction,
        template: createTemplateAction,
        rule: createRuleAction,
        affiliate: suspendAffiliateAction,
      }}
    />
  );
}

export function WhatsAppScreen({
  user,
  brand,
  timezone,
  query,
  settings,
  templates,
  rules,
  queue,
  prefs,
  affiliates,
  campaigns,
  actions,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  query: Query;
  settings: WhatsAppSettingsPublic | null;
  templates: NotificationTemplate[];
  rules: NotificationRule[];
  queue: NotificationQueueItem[];
  prefs: AffiliateNotificationSettings[];
  affiliates: Ref[];
  campaigns: Ref[];
  actions: { saveSettings: Action; test: Action; worker: Action; template: Action; rule: Action; affiliate: Action };
}) {
  const affiliateName = new Map(affiliates.map((a) => [a.id, a.name]));
  const campaignName = new Map(campaigns.map((c) => [c.id, c.name]));
  const nameOf = (id: string | null) => (id ? affiliateName.get(id) ?? `${id.slice(0, 8)}…` : '—');
  const templateName = new Map(templates.map((t) => [t.id, t.name]));
  const when = (iso: string | null) => (iso ? formatAffiliateDateTime(iso, timezone) : null);

  const activeTemplates = templates.filter((t) => t.status === 'active').length;
  const enabledRules = rules.filter((r) => r.enabled).length;
  const waiting = queue.filter((q) => q.status === 'pending' || q.status === 'processing').length;
  const broken = queue.filter((q) => q.status === 'failed' || q.status === 'dead_letter').length;
  const status = settings?.connection_status ?? 'unknown';
  const health: HealthItem[] = [
    {
      label: 'Connection',
      value: outcomeLabel(status),
      sub: settings?.last_tested_at ? `Tested ${when(settings.last_tested_at)}` : 'Never tested',
      tab: 'connection',
      tone: status === 'connected' ? 'ok' : status === 'error' ? 'bad' : undefined,
    },
    { label: 'Outbound sends', value: settings?.is_enabled ? 'Enabled' : 'Off', sub: settings?.is_enabled ? 'Worker sends messages' : 'Items skip with provider_disabled', tab: 'connection', tone: settings?.is_enabled ? 'ok' : undefined },
    { label: 'Templates · rules', value: `${activeTemplates} · ${enabledRules}`, sub: 'Active templates · enabled rules', tab: enabledRules ? 'rules' : 'templates' },
    {
      label: 'Queue (latest 20)',
      value: broken ? `${broken} failed` : `${waiting} waiting`,
      sub: broken ? `${waiting} waiting · failed or dead-lettered need a look` : 'Nothing failed',
      tab: 'queue',
      tone: broken ? 'bad' : undefined,
    },
  ];

  const prefRows: PrefRow[] = prefs.map((p) => ({
    affiliate_id: p.affiliate_id,
    name: nameOf(p.affiliate_id),
    enabled: p.whatsapp_enabled,
    verification: p.verification_status,
    suspended: p.admin_suspended,
    reason: p.admin_suspension_reason ?? null,
    number: p.whatsapp_number ? `***${p.whatsapp_number.slice(-4)}` : null,
    effective: effectiveWhatsAppOptIn(p),
    why: p.admin_suspended ? 'admin_suspended' : !p.whatsapp_enabled ? 'not_opted_in' : p.verification_status !== 'verified' ? p.verification_status : null,
  }));
  const queueRows: QueueRow[] = queue.map((item) => ({
    id: item.id,
    external_lead_id: item.external_lead_id,
    affiliateName: nameOf(item.affiliate_id),
    status: item.status,
    delivery: item.delivery_status,
    attempts: `${item.attempts} / ${item.max_attempts}`,
    next: item.status === 'pending' || item.status === 'failed' ? when(item.next_attempt_at) : null,
    providerMessageId: item.provider_message_id,
    error: item.last_error_redacted,
  }));

  const initialTab = query.saved ? SAVED_TAB[query.saved] ?? 'connection' : query.worker != null ? 'queue' : 'connection';

  const connection = (
    <div className={ui.split}>
      <form action={actions.saveSettings} className={ui.card} aria-labelledby="wa-conn">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="wa-conn">
            Provider connection
          </h2>
          <span className={ui.cardNote}>* required</span>
        </div>
        <p className={ui.note}>
          API tokens are encrypted server-side. Point GREEN-API at the Affluxa webhook URL with an Authorization header (webhookUrlToken) — do not use a
          GREEN_API_WEBHOOK_SECRET env var.
        </p>
        <div className={ui.grid2}>
          <label className={ui.field} htmlFor="wa-instance">
            Instance ID *
            <input id="wa-instance" name="instance_id" required maxLength={128} defaultValue={settings?.instance_id ?? ''} className={`${ui.input} ${ui.inputMono}`} />
          </label>
          <label className={ui.field} htmlFor="wa-url">
            API URL *
            <input id="wa-url" name="api_url" required defaultValue={settings?.api_url ?? 'https://api.green-api.com'} className={`${ui.input} ${ui.inputMono}`} />
          </label>
          <label className={ui.field} htmlFor="wa-token">
            <span className={ui.fieldLabel}>
              API token {settings?.has_token ? <span className={ui.fieldHint}>· saved …{settings.token_last4}</span> : null}
            </span>
            <input id="wa-token" name="api_token" type="password" autoComplete="off" placeholder={settings?.has_token ? 'Leave blank to keep existing' : ''} className={ui.input} />
          </label>
          <label className={ui.field} htmlFor="wa-secret">
            <span className={ui.fieldLabel}>
              Webhook authorization token {settings?.has_webhook_secret ? <span className={ui.fieldHint}>· configured</span> : null}
            </span>
            <input
              id="wa-secret"
              name="webhook_secret"
              type="password"
              autoComplete="off"
              placeholder={settings?.has_webhook_secret ? 'Leave blank to keep existing' : 'Same value as GREEN-API webhookUrlToken'}
              className={ui.input}
            />
          </label>
        </div>
        <div className={styles.webhook}>
          <span className={ui.sub}>Webhook URL for GREEN-API</span>
          <code>/api/webhooks/green-api</code>
          <CopyButton value="/api/webhooks/green-api" withOrigin label="Copy URL" className={styles.copy} ariaLabel="Copy webhook URL" />
          <span className={ui.sub} style={{ flexBasis: '100%' }}>
            GREEN-API sends the token above as the <span className={ui.mono}>Authorization</span> header. Do not use a separate env named
            GREEN_API_WEBHOOK_SECRET.
          </span>
        </div>
        <label className={styles.check}>
          <input type="checkbox" name="is_enabled" defaultChecked={settings?.is_enabled ?? false} />
          Enable outbound sends
          <small>When off, sold events still queue but every item is skipped with provider_disabled.</small>
        </label>
        <div className={ui.formFoot}>
          <button type="submit" className={ui.btnPrimary}>
            Save settings
          </button>
          <button type="submit" formAction={actions.test} className={ui.btn}>
            Test connection
          </button>
          <span className={`${ui.note} ${ui.pushRight}`}>Audited as whatsapp.settings.update</span>
        </div>
      </form>
      <section className={ui.card} aria-labelledby="wa-status">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="wa-status">
            Status
          </h2>
          <span className={`${ui.pill} ${ui[CONNECTION_TONE[status] ?? 'tone-archived']}`}>{outcomeLabel(status)}</span>
        </div>
        <dl className={styles.statusList}>
          <dt>Last tested</dt>
          <dd>{when(settings?.last_tested_at ?? null) ?? 'Never'}</dd>
          <dt>Last error</dt>
          <dd className={settings?.last_error_redacted ? styles.bad : undefined}>{settings?.last_error_redacted ?? 'None'}</dd>
          <dt>Outbound</dt>
          <dd>
            <b>{settings?.is_enabled ? 'Enabled' : 'Off'}</b>
          </dd>
        </dl>
        <p className={ui.note}>Provider outages never block CI4 ingest — sold events keep queueing and the worker retries with backoff.</p>
      </section>
    </div>
  );

  const templatesPanel = (
    <div className={ui.split}>
      <section className={ui.card} aria-labelledby="wa-tpls">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="wa-tpls">
            Templates
          </h2>
        </div>
        {templates.length === 0 ? (
          <div className={ui.emptySm}>
            <b>No templates</b>
            <p>Create an active sold-lead template before enabling rules.</p>
          </div>
        ) : (
          <div className={styles.tplList}>
            {templates.map((tpl) => (
              <div key={tpl.id} className={styles.tpl}>
                <span className={styles.tplHead}>
                  <b>{tpl.name}</b>
                  <span className={ui.sub}>v{tpl.version}</span>
                  <span className={`${ui.pill} ${ui[tpl.status === 'active' ? 'tone-active' : tpl.status === 'draft' ? 'tone-draft' : 'tone-archived']}`}>{outcomeLabel(tpl.status)}</span>
                </span>
                <span className={styles.tplBody}>{tpl.body}</span>
                <span className={ui.sub}>
                  <span className={ui.mono}>{tpl.event_type}</span> · used by {rules.filter((r) => r.template_id === tpl.id).length} rule(s)
                </span>
                <DeleteRecordButton resource="message-templates" id={tpl.id} name={tpl.name} kind="message template" />
              </div>
            ))}
          </div>
        )}
      </section>
      <TemplateForm key={`tpl-${templates.length}`} action={actions.template} />
    </div>
  );

  const rulesPanel = (
    <div className={ui.split}>
      <div className={ui.col}>
        <section className={ui.card} aria-labelledby="wa-rules">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="wa-rules">
              Rules
            </h2>
          </div>
          {rules.length === 0 ? (
            <div className={ui.emptySm}>
              <b>No rules</b>
              <p>Add a sold-lead rule to start enqueue sends.</p>
            </div>
          ) : (
            <div className={styles.tplList}>
              {rules.map((rule) => (
                <div key={rule.id} className={styles.tpl}>
                  <span className={styles.tplHead}>
                    <b>{rule.name}</b>
                    <span className={`${ui.mono} ${ui.sub}`}>{rule.event_type}</span>
                    <span className={`${ui.pill} ${ui[rule.enabled ? 'tone-active' : 'tone-archived']}`}>{rule.enabled ? 'Enabled' : 'Disabled'}</span>
                  </span>
                  <span className={ui.sub}>
                    Template: {templateName.get(rule.template_id) ?? `${rule.template_id.slice(0, 8)}…`} ·{' '}
                    {rule.campaign_ids.length ? rule.campaign_ids.map((id) => campaignName.get(id) ?? `${id.slice(0, 8)}…`).join(', ') : 'All campaigns'}
                  </span>
                  <span className={styles.flags}>
                    {rule.require_opt_in ? <span className={ui.chip}>opt-in required</span> : null}
                    {rule.require_verified ? <span className={ui.chip}>verified required</span> : null}
                  </span>
                  <DeleteRecordButton resource="message-rules" id={rule.id} name={rule.name} kind="message rule" />
                </div>
              ))}
            </div>
          )}
        </section>
        <section className={ui.card} aria-labelledby="wa-who">
          <h2 className={ui.cardTitle} id="wa-who">
            Who gets a message?
          </h2>
          <p className={ui.note}>The worker checks these in order for every sold lead. The first “no” is logged as the skip reason.</p>
          <ol className={styles.checklist}>
            {SKIP_REASONS.map((reason) => (
              <li key={reason.code}>
                <b>{reason.title}</b>
                <code>else skipped: {reason.code}</code>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <RuleForm key={`rule-${rules.length}`} action={actions.rule} templates={templates.map(({ id, name, status }) => ({ id, name, status }))} campaigns={campaigns} />
    </div>
  );

  return (
    <ClearAdminShell brand={brand} activeHref="/whatsapp" user={user} crumbs={[{ label: 'Messaging' }, { label: 'WhatsApp Notifications' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>WhatsApp Notifications</h1>
            <p className={ui.lede}>GREEN-API connection, templates, sold-lead rules, affiliate eligibility and async queue.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/notification-logs" className={ui.btn}>
              Notification logs
            </Link>
            <form action={actions.worker}>
              <button type="submit" className={ui.btnPrimary}>
                Run worker tick
              </button>
            </form>
          </div>
        </header>

        {query.error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Couldn&apos;t complete that</b>
            <span>{query.error}</span>
          </div>
        ) : null}
        {query.saved && SAVED_TEXT[query.saved] ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            {SAVED_TEXT[query.saved]}
          </p>
        ) : null}
        {query.tested ? (
          <p className={`${ui.banner} ${query.tested === 'connected' ? ui.bannerOk : ui.bannerBad}`} role="status">
            Connection test: {outcomeLabel(query.tested)}.
          </p>
        ) : null}
        {query.worker != null ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            Worker tick processed {query.worker} queue item(s).{' '}
            <Link href="/notification-logs" className={ui.cardLink}>
              See logs →
            </Link>
          </p>
        ) : null}

        <WhatsAppTabs
          key={`${initialTab}:${query.saved ?? ''}:${query.worker ?? ''}:${query.tested ?? ''}`}
          initial={initialTab}
          health={health}
          tabs={[
            { id: 'connection', label: 'Connection', content: connection },
            { id: 'templates', label: 'Templates', count: templates.length, content: templatesPanel },
            { id: 'rules', label: 'Rules', count: rules.length, content: rulesPanel },
            { id: 'affiliates', label: 'Affiliates', count: prefs.length, content: <AffiliateOverrides action={actions.affiliate} prefs={prefRows} affiliates={affiliates} /> },
            { id: 'queue', label: 'Queue', count: queue.length, content: <QueueTable rows={queueRows} statuses={QUEUE_STATUSES} /> },
          ]}
        />
      </div>
    </ClearAdminShell>
  );
}
