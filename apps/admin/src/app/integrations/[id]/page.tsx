import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  DEFAULT_IDENTITY_MAPPING,
  INTEGRATION_REPLAY_TTL_SECONDS,
  INTEGRATION_TIMESTAMP_SKEW_SECONDS,
  type IntegrationRecord,
} from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { DeleteRecordButton } from '@/components/delete-record-button';
import {
  getIntegration,
  getMappingConfig,
  listIntegrationKeys,
  listRequestLogs,
} from '@/lib/integration/admin-service';
import { consumeOneTimeSecret } from '@/lib/integration/one-time-secret';
import {
  buildCi4BearerPhpSnippet,
  buildCi4PhpSnippet,
  CI4_AUTH_HEADERS,
  CI4_AUTH_HEADERS_V2,
  ci4WebhookV2BaseFromV1,
  CI4_WEBHOOK_ENDPOINTS,
  resolveCi4WebhookBaseUrl,
} from '@/lib/integration/ci4-webhook-docs';
import {
  INTEGRATION_PERMISSION_NOTES,
  INTEGRATION_STATUS_TONE,
  KEY_STATUS_TONE,
  cap,
  requestLogStats,
} from '@/lib/integration/integration-view';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { CopyButton } from '@/components/copy-button';
import { IntegrationTabs } from '@/components/integration-tabs';
import { IntegrationKeyActions } from '@/components/integration-key-actions';
import { IntegrationFieldMappingForm, IntegrationStatusMappingForm } from '@/components/integration-mapping-forms';
import { IntegrationMappingTest } from '@/components/integration-mapping-test';
import { IntegrationRequestLogsTable, type RequestLogRow } from '@/components/integration-request-logs-table';
import { issueKeyAction, mappingAction, revokeKeyAction, rotateKeyAction } from '../actions';
import ui from '../../clear-ui.module.css';
import styles from '../integrations.module.css';

type Params = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

type KeysResult = Awaited<ReturnType<typeof listIntegrationKeys>>;
type MappingsResult = Awaited<ReturnType<typeof getMappingConfig>>;
type LogsResult = Awaited<ReturnType<typeof listRequestLogs>>;
type Action = (formData: FormData) => Promise<void>;
export type IntegrationDetailActions = { issueKey: Action; revokeKey: Action; rotateKey: Action; mapping: Action };

export default async function IntegrationDetailPage({ params, searchParams }: Params) {
  let profile;
  try {
    profile = await requirePermission('integrations.manage');
  } catch {
    redirect('/login');
  }

  const { id } = await params;
  const query = await searchParams;
  const issued = consumeOneTimeSecret(query.issued);
  const integration = await getIntegration(id);
  if (!integration.ok) {
    redirect('/integrations');
  }
  const [keys, mappings, logs, locale] = await Promise.all([
    listIntegrationKeys(id),
    getMappingConfig(id),
    listRequestLogs({ integrationId: id, limit: 25 }),
    loadAdminLocale(),
  ]);

  return (
    <IntegrationDetailScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      integration={integration.value}
      keys={keys}
      mappings={mappings}
      // The stores return DEFAULT_IDENTITY_MAPPING itself when nothing is configured.
      defaultMapping={mappings.ok && mappings.value === DEFAULT_IDENTITY_MAPPING}
      logs={logs}
      query={query}
      issued={issued}
      webhookBaseUrl={resolveCi4WebhookBaseUrl()}
      actions={{ issueKey: issueKeyAction, revokeKey: revokeKeyAction, rotateKey: rotateKeyAction, mapping: mappingAction }}
    />
  );
}

export function IntegrationDetailScreen({
  user,
  brand,
  timezone,
  integration,
  keys,
  mappings,
  defaultMapping,
  logs,
  query,
  issued,
  webhookBaseUrl,
  actions,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  integration: IntegrationRecord;
  keys: KeysResult;
  mappings: MappingsResult;
  /** True when no custom mappings exist and the identity mapping applies. */
  defaultMapping: boolean;
  logs: LogsResult;
  query: Record<string, string | undefined>;
  /** Secret issued by the last key action (consumed once, never stored in the URL). */
  issued: { secret: string; keyId: string } | null;
  webhookBaseUrl: string;
  actions: IntegrationDetailActions;
}) {
  const id = integration.id;
  const keyRows = keys.ok ? keys.value : [];
  const logRows = logs.ok ? logs.value : [];
  const activeKeys = keyRows.filter((key) => key.status === 'active').length;
  const stats = requestLogStats(logRows);
  const fieldMappings = mappings.ok && !defaultMapping ? mappings.value.field_mappings : [];
  const statusMappings = mappings.ok && !defaultMapping ? mappings.value.status_mappings : [];
  const fmt = (iso: string | null) => (iso ? formatAffiliateDateTime(iso, timezone) : '—');
  const allLogsHref = `/integrations/request-logs?integration_id=${encodeURIComponent(id)}`;
  const initialTab = issued || query.revoked || query.created ? 'credentials' : query.mapped ? 'mapping' : 'overview';

  const logTableRows: RequestLogRow[] = logRows.map((log) => ({
    id: log.id,
    integration_id: log.integration_id,
    integrationName: null,
    request_id: log.request_id,
    method: log.method,
    path: log.path,
    status_code: log.status_code,
    outcome: log.outcome,
    error_code: log.error_code,
    duration_ms: log.duration_ms,
    received: fmt(log.received_at),
  }));

  const overview = (
    <>
      <div className={ui.kpis}>
        <div className={ui.kpi}>
          <span>Recent requests</span>
          <b>{stats.total}</b>
          <small>Latest {logRows.length} logged</small>
        </div>
        <div className={ui.kpi}>
          <span>Rejected · errors</span>
          <b>{stats.failed}</b>
          <small>{stats.counts.duplicate ?? 0} duplicates</small>
        </div>
        <div className={ui.kpi}>
          <span>Last request</span>
          <b style={{ fontSize: 17 }}>{logRows[0] ? fmt(logRows[0].received_at) : '—'}</b>
          <small>{logRows[0] ? `${logRows[0].method} ${logRows[0].path}` : 'No calls yet'}</small>
        </div>
        <div className={ui.kpi}>
          <span>Active keys</span>
          <b>{keys.ok ? activeKeys : '—'}</b>
          <small>{keyRows.length} issued in total</small>
        </div>
      </div>
      <div className={ui.split}>
        <section className={ui.card} aria-labelledby="int-endpoints">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="int-endpoints">
              Endpoints
            </h2>
            <Link href="/integrations/webhook" className={ui.cardLink}>
              Full API docs →
            </Link>
          </div>
          <ul className={styles.rows}>
            {CI4_WEBHOOK_ENDPOINTS.map((endpoint) => (
              <li key={`${endpoint.method}:${endpoint.path}`} className={styles.row}>
                <span className={styles.method}>{endpoint.method}</span>
                <span className={styles.cellStack}>
                  <code>{webhookBaseUrl + endpoint.path}</code>
                  <span className={ui.sub}>{endpoint.summary}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className={ui.card} aria-labelledby="int-access">
          <h2 className={ui.cardTitle} id="int-access">
            Access
          </h2>
          <dl className={ui.kv}>
            <dt>Permissions</dt>
            <dd>
              {integration.permissions.length ? (
                <span className={ui.chips}>
                  {integration.permissions.map((permission) => (
                    <span key={permission} className={`${ui.chip} ${ui.chipAcc}`} title={INTEGRATION_PERMISSION_NOTES[permission]}>
                      {permission}
                    </span>
                  ))}
                </span>
              ) : (
                <span className={ui.muted}>None</span>
              )}
            </dd>
            <dt>IP allowlist</dt>
            <dd>
              {integration.ip_allowlist.length ? (
                <span className={ui.chips}>
                  {integration.ip_allowlist.map((ip) => (
                    <span key={ip} className={ui.chip}>
                      {ip}
                    </span>
                  ))}
                </span>
              ) : (
                <span className={ui.muted}>Any IP</span>
              )}
            </dd>
            <dt>Rate limit</dt>
            <dd>
              <b>{integration.rate_limit_per_minute}</b> requests / minute
            </dd>
            <dt>Created</dt>
            <dd>{fmt(integration.created_at)}</dd>
            <dt>Updated</dt>
            <dd>{fmt(integration.updated_at)}</dd>
          </dl>
        </section>
      </div>
      <section className={ui.card} aria-labelledby="int-signing">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="int-signing">
            Signing requests
          </h2>
          <span className={ui.cardNote}>HMAC-SHA256 · hex</span>
        </div>
        <ul className={styles.rows}>
          {CI4_AUTH_HEADERS.map((header) => (
            <li key={header.name} className={styles.row} style={{ gridTemplateColumns: 'minmax(0, 180px) minmax(0, 1fr)' }}>
              <code>{header.name}</code>
              <span className={ui.sub}>
                {header.required ? '' : 'Optional · '}
                {header.description}
              </span>
            </li>
          ))}
        </ul>
        <p className={styles.formula}>
          {'X-Signature = hex(HMAC-SHA256(secret, `${timestamp}.${requestId}.${rawBody}`))'}
        </p>
        <p className={ui.note}>
          Timestamps more than {INTEGRATION_TIMESTAMP_SKEW_SECONDS} s off are refused; a request ID can&apos;t be reused for {INTEGRATION_REPLAY_TTL_SECONDS} s.
          Errors you may see: “Missing required authentication headers.”, “Request timestamp outside allowed window.”, “Replay detected for request ID.”, “Invalid
          signature.”, “Invalid or revoked integration key.”, “Integration is inactive.”
        </p>
        <div className={styles.preHead}>
          <b>CI4 PHP example</b>
          <CopyButton value={buildCi4PhpSnippet(webhookBaseUrl)} className={`${ui.btn} ${ui.btnSm}`} label="Copy code" />
        </div>
        <pre className={styles.pre} tabIndex={0}>
          {buildCi4PhpSnippet(webhookBaseUrl)}
        </pre>
        <h3 className={ui.cardTitle} id="int-bearer" style={{ marginTop: '1.25rem' }}>
          Version 2 bearer authentication
        </h3>
        <p className={ui.note}>
          POST {ci4WebhookV2BaseFromV1(webhookBaseUrl)}/leads with the same JSON body. Send the secret in Authorization and a unix timestamp within ±300 seconds.
        </p>
        <ul className={styles.rows}>
          {CI4_AUTH_HEADERS_V2.map((header) => (
            <li key={header.name} className={styles.row} style={{ gridTemplateColumns: 'minmax(0, 180px) minmax(0, 1fr)' }}>
              <code>{header.name}</code>
              <span className={ui.sub}>
                {header.required ? '' : 'Optional · '}
                {header.description}
              </span>
            </li>
          ))}
        </ul>
        <div className={styles.preHead}>
          <b>CI4 PHP example (v2)</b>
          <CopyButton
            value={buildCi4BearerPhpSnippet(ci4WebhookV2BaseFromV1(webhookBaseUrl))}
            className={`${ui.btn} ${ui.btnSm}`}
            label="Copy code"
          />
        </div>
        <pre className={styles.pre} tabIndex={0}>
          {buildCi4BearerPhpSnippet(ci4WebhookV2BaseFromV1(webhookBaseUrl))}
        </pre>
      </section>
    </>
  );

  const credentials = (
    <section className={ui.card} aria-labelledby="int-keys">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="int-keys">
          API keys
        </h2>
        <span className={ui.cardNote}>The secret is shown once when you issue or rotate a key. Rotating revokes the old key immediately.</span>
      </div>
      <form action={actions.issueKey} className={styles.inlineForm}>
        <input type="hidden" name="integration_id" value={id} />
        <label className={`${ui.field} ${styles.field}`}>
          Key label
          <input name="label" placeholder="Key label" defaultValue="primary" className={ui.input} />
        </label>
        <button type="submit" className={ui.btnPrimary}>
          Issue key
        </button>
      </form>
      {!keys.ok ? (
        <div className={ui.errorBox} role="alert">
          <b>Unable to load keys</b>
          <p>{keys.error}</p>
        </div>
      ) : keyRows.length === 0 ? (
        <div className={ui.emptySm}>
          <b>No keys</b>
          <p>Issue an HMAC key for CI4.</p>
        </div>
      ) : (
        <>
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <caption className="afx-visually-hidden">API keys</caption>
              <colgroup>
                <col style={{ width: '28%' }} />
                <col style={{ width: '20%' }} />
                <col style={{ width: '96px' }} />
                <col className={ui.colCreated} style={{ width: '16%' }} />
                <col className={ui.colContact} style={{ width: '16%' }} />
                <col style={{ width: '160px' }} />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Key ID</th>
                  <th scope="col">Label</th>
                  <th scope="col">Status</th>
                  <th scope="col" className={ui.colCreated}>
                    Created
                  </th>
                  <th scope="col" className={ui.colContact}>
                    Last used
                  </th>
                  <th scope="col">
                    <span className="afx-visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {keyRows.map((key) => (
                  <tr key={key.id} style={{ cursor: 'default' }}>
                    <td>
                      <span className={`${ui.mono} ${ui.ellipsis}`} title={key.key_id}>
                        {key.key_id}
                      </span>
                    </td>
                    <td>
                      <span className={ui.ellipsis} title={key.label}>
                        {key.label}
                      </span>
                    </td>
                    <td>
                      <span className={`${ui.pill} ${ui[KEY_STATUS_TONE[key.status] ?? 'tone-archived']}`}>{cap(key.status)}</span>
                    </td>
                    <td className={`${ui.colCreated} ${ui.sub}`}>{fmt(key.created_at)}</td>
                    <td className={`${ui.colContact} ${ui.sub}`}>{key.last_used_at ? fmt(key.last_used_at) : 'Never'}</td>
                    <td>
                      {key.status === 'active' ? (
                        <IntegrationKeyActions
                          integrationId={id}
                          keyRowId={key.id}
                          keyId={key.key_id}
                          rotateAction={actions.rotateKey}
                          revokeAction={actions.revokeKey}
                        />
                      ) : (
                        <span className={ui.sub}>{key.revoked_at ? `Revoked ${fmt(key.revoked_at)}` : '—'}</span>
                      )}
                      <DeleteRecordButton resource="integration-keys" id={key.id} name={key.key_id} kind="integration key" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className={ui.cards} aria-label="API keys">
            {keyRows.map((key) => (
              <li key={key.id} className={ui.mCard}>
                <span className={ui.mCardTop}>
                  <b className={`${ui.mono} ${ui.ellipsis}`}>{key.key_id}</b>
                  <span className={`${ui.pill} ${ui[KEY_STATUS_TONE[key.status] ?? 'tone-archived']}`}>{cap(key.status)}</span>
                </span>
                <span className={`${ui.sub} ${ui.ellipsis}`}>{key.label}</span>
                <span className={ui.sub}>
                  Created {fmt(key.created_at)} · last used {key.last_used_at ? fmt(key.last_used_at) : 'never'}
                </span>
                {key.status === 'active' ? (
                  <div>
                    <IntegrationKeyActions
                      integrationId={id}
                      keyRowId={key.id}
                      keyId={key.key_id}
                      rotateAction={actions.rotateKey}
                      revokeAction={actions.revokeKey}
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className={ui.note}>Store the key ID and secret in CI4&apos;s secret config (AFFLUXA_INTEGRATION_KEY_ID / AFFLUXA_INTEGRATION_SECRET). Secrets are never displayed again.</p>
    </section>
  );

  const mapping = (
    <div className={ui.split}>
      <div className={ui.col}>
        <section className={ui.card} aria-labelledby="int-fmap">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="int-fmap">
              Field mapping
            </h2>
            {defaultMapping ? <span className={ui.cardNote}>Default identity mapping in use</span> : null}
          </div>
          {!mappings.ok ? (
            <div className={ui.errorBox} role="alert">
              <b>Unable to load mappings</b>
              <p>{mappings.error}</p>
            </div>
          ) : fieldMappings.length === 0 ? (
            <div className={ui.emptySm}>
              <b>No custom field mappings</b>
              <p>Until you add one, CI4 lead fields are matched by name (identity mapping).</p>
            </div>
          ) : (
            <ul className={styles.mapList} aria-label="Field mappings">
              {fieldMappings.map((rule) => (
                <li key={`${rule.source_path}->${rule.target_path}`} className={styles.mapRow}>
                  <code>{rule.source_path}</code>
                  <span aria-hidden="true">→</span>
                  <code>{rule.target_path}</code>
                  <span className={styles.mapMeta}>
                    <span className={ui.chip}>{rule.value_type}</span>
                    {rule.required ? <span className={`${ui.chip} ${ui.chipAcc}`}>required</span> : null}
                    {rule.default_value != null ? <span className={ui.chip}>default {rule.default_value}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <IntegrationFieldMappingForm integrationId={id} action={actions.mapping} />
        </section>
        <section className={ui.card} aria-labelledby="int-smap">
          <h2 className={ui.cardTitle} id="int-smap">
            Status mapping
          </h2>
          {statusMappings.length ? (
            <ul className={styles.mapList} aria-label="Status mappings">
              {statusMappings.map((rule) => (
                <li key={rule.source_status} className={styles.mapRow}>
                  <code>{rule.source_status}</code>
                  <span aria-hidden="true">→</span>
                  <b>{rule.target_status}</b>
                  <span />
                </li>
              ))}
            </ul>
          ) : mappings.ok ? (
            <p className={ui.note}>No status mappings yet.</p>
          ) : null}
          <IntegrationStatusMappingForm integrationId={id} action={actions.mapping} />
          <p className={ui.note}>
            <span className={ui.mono}>lead.status</span> must already be canonical (created, accepted, filtered, sold, rejected, corrected) — anything else is rejected
            before mapping runs. Status mappings only apply when custom field mappings exist and a field mapping targets <span className={ui.mono}>status</span> from
            another path (e.g. <span className={ui.mono}>lead.fields.ci4_status</span>); unmapped values are then rejected with “Unknown status mapping for: …”.
          </p>
        </section>
        {mappings.ok ? (
          <details className={styles.details}>
            <summary>Show mapping JSON</summary>
            <pre className={styles.pre} style={{ marginTop: 8 }} tabIndex={0}>
              {JSON.stringify(mappings.value, null, 2)}
            </pre>
          </details>
        ) : null}
      </div>
      <section className={ui.card} aria-labelledby="int-test">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="int-test">
            Test with a sample payload
          </h2>
          <span className={ui.cardNote}>Runs in your browser · nothing is saved or sent</span>
        </div>
        {mappings.ok ? (
          <IntegrationMappingTest config={mappings.value} />
        ) : (
          <p className={ui.note}>Available once mappings load.</p>
        )}
      </section>
    </div>
  );

  const logsPanel = (
    <section className={ui.card} aria-labelledby="int-logs">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="int-logs">
          Request logs
        </h2>
        <Link href={allLogsHref} className={ui.cardLink}>
          View all in request logs →
        </Link>
      </div>
      <span className={ui.cardNote}>
        Latest 25 for {integration.name} · times in {timezone}
      </span>
      {!logs.ok ? (
        <div className={ui.errorBox} role="alert">
          <b>Unable to load request logs</b>
          <p>{logs.error}</p>
        </div>
      ) : logTableRows.length === 0 ? (
        <div className={ui.emptySm}>
          <b>No logs</b>
          <p>Inbound authenticated requests appear here.</p>
        </div>
      ) : (
        <IntegrationRequestLogsTable rows={logTableRows} />
      )}
    </section>
  );

  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/integrations"
      user={user}
      crumbs={[{ label: 'Platform' }, { label: 'Integrations', href: '/integrations' }, { label: integration.name }]}
    >
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <div className={ui.titleRow}>
              <h1 className={ui.title}>{integration.name}</h1>
              <span className={`${ui.pill} ${ui.pillLg} ${ui[INTEGRATION_STATUS_TONE[integration.status] ?? 'tone-archived']}`}>{cap(integration.status)}</span>
            </div>
            <p className={ui.lede}>
              Slug <span className={ui.mono}>{integration.slug}</span> · {integration.status}
              {integration.description ? ` · ${integration.description}` : ''}
            </p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/integrations/webhook" className={ui.btn}>
              CI4 webhook API
            </Link>
            <Link href="/integrations" className={ui.btn}>
              Back
            </Link>
            <DeleteRecordButton resource="integrations" id={id} name={integration.name} kind="integration" redirectTo="/integrations" />
          </div>
        </header>

        {query.error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Action failed</b>
            <span>{query.error}</span>
          </div>
        ) : null}
        {query.created ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            <b>Integration created.</b> <span>Issue an HMAC key for CI4 next.</span>
          </p>
        ) : null}
        {query.revoked ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            <b>Key revoked.</b> <span>Calls signed with it are now refused.</span>
          </p>
        ) : null}
        {query.mapped ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            <b>Mapping saved.</b>
          </p>
        ) : null}
        {integration.status !== 'active' ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="note">
            <b>{cap(integration.status)}.</b>
            <span>CI4 calls are refused with 403 “Integration is inactive.” Keys stay valid for when it is active again.</span>
          </div>
        ) : null}

        {issued ? (
          <div className={styles.secret} role="status">
            <b>Copy this secret now — it will not be shown again.</b>
            <div className={styles.secretRow}>
              <span>Key ID</span>
              <code>{issued.keyId}</code>
              <CopyButton value={issued.keyId} className={`${ui.btn} ${ui.btnSm}`} ariaLabel="Copy key ID" />
            </div>
            <div className={styles.secretRow}>
              <span>Secret</span>
              <code>{issued.secret}</code>
              <CopyButton value={issued.secret} className={`${ui.btn} ${ui.btnSm}`} ariaLabel="Copy secret" />
            </div>
            <span className={ui.note}>Store it in CI4&apos;s secret config (e.g. AFFLUXA_INTEGRATION_SECRET). Reloading this page will not show it again.</span>
          </div>
        ) : null}

        <IntegrationTabs
          label="Sections"
          initial={initialTab}
          tabs={[
            { id: 'overview', label: 'Overview', panel: overview },
            { id: 'credentials', label: 'Credentials', count: keys.ok ? activeKeys : null, panel: credentials },
            { id: 'mapping', label: 'Mapping', count: mappings.ok ? fieldMappings.length + statusMappings.length : null, panel: mapping },
            { id: 'logs', label: 'Logs', count: logs.ok ? logRows.length : null, panel: logsPanel },
          ]}
        />
      </div>
    </ClearAdminShell>
  );
}
