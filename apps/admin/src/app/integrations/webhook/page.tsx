import { SearchSelect } from '@affluxa/ui';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { DEFAULT_IDENTITY_MAPPING, type IntegrationRecord } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { getMappingConfig, listIntegrationKeys, listIntegrations, listRequestLogs } from '@/lib/integration/admin-service';
import {
  buildCi4BearerPhpSnippet,
  buildCi4PhpSnippet,
  CI4_AUTH_HEADERS,
  CI4_AUTH_HEADERS_V2,
  CI4_INTEGRATION_BASE_PATH,
  CI4_LEAD_EVENT_PAYLOAD_EXAMPLE,
  CI4_LEAD_PAYLOAD_FIELDS,
  CI4_LEAD_SYNC_PAYLOAD_EXAMPLE,
  CI4_WEBHOOK_ENDPOINTS,
  ci4WebhookV2BaseFromV1,
  resolveCi4WebhookBaseUrl,
} from '@/lib/integration/ci4-webhook-docs';
import { CI4_RESPONSES, readinessChecks, webhookUrlSource, type ReadinessCheck } from '@/lib/integration/integration-view';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { CopyButton } from '@/components/copy-button';
import { IntegrationTabs } from '@/components/integration-tabs';
import { IntegrationExamples, IntegrationPayloadFields, IntegrationSignatureTester } from '@/components/integration-webhook-tools';
import ui from '../../clear-ui.module.css';
import styles from '../integrations.module.css';

type Query = { integration?: string };

const HEADER_BLOCK = `X-Integration-Key: ik_…
X-Request-Timestamp: 1732012800
X-Request-Id: outbox_evt_ci4_lead_1001_created_0
X-Signature: <hmac_hex>
Idempotency-Key: evt_ci4_lead_1001_created
Content-Type: application/json`;

const HEADER_BLOCK_V2 = `Authorization: Bearer affluxa_sk_…
X-Request-Timestamp: 1732012800
Idempotency-Key: evt_ci4_lead_1001_created
Content-Type: application/json`;

const FLOW = [
  { title: 'CI4 outbox', detail: 'Lead accepted in CI4' },
  { title: 'Signed HTTPS request', detail: 'HMAC headers, JSON body' },
  { title: 'Affluxa ingest', detail: 'Auth, validate, map' },
  { title: 'Lead + events', detail: 'Caps, WhatsApp, payouts' },
];

export type Readiness = {
  integrations: Pick<IntegrationRecord, 'id' | 'name'>[];
  selectedId: string;
  name: string;
  checks: ReadinessCheck[];
} | null;

export default async function Ci4WebhookDocsPage({ searchParams }: { searchParams?: Promise<Query> }) {
  let profile;
  try {
    profile = await requirePermission('integrations.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const query = (await searchParams) ?? {};
  const webhookBaseUrl = resolveCi4WebhookBaseUrl();
  const { source, local } = webhookUrlSource(process.env, webhookBaseUrl);
  const [integrations, locale] = await Promise.all([listIntegrations().catch(() => null), loadAdminLocale()]);

  // Read-only readiness check for one integration (?integration=<id>, default the first).
  let readiness: Readiness = null;
  const list = integrations && integrations.ok ? integrations.value : [];
  const selected = list.find((row) => row.id === query.integration) ?? list[0];
  if (selected) {
    const [keys, mapping, logs] = await Promise.all([
      listIntegrationKeys(selected.id).catch(() => null),
      getMappingConfig(selected.id).catch(() => null),
      listRequestLogs({ integrationId: selected.id, limit: 200 }).catch(() => null),
    ]);
    const health = logs && logs.ok ? logs.value.find((log) => log.method === 'GET' && log.path.endsWith('/health') && log.status_code === 200) : undefined;
    readiness = {
      integrations: list.map(({ id, name }) => ({ id, name })),
      selectedId: selected.id,
      name: selected.name,
      checks: readinessChecks({
        integration: selected,
        keys: keys && keys.ok ? keys.value : null,
        mapping:
          mapping && mapping.ok
            ? {
                custom: mapping.value !== DEFAULT_IDENTITY_MAPPING && mapping.value.field_mappings.length > 0,
                fields: mapping.value === DEFAULT_IDENTITY_MAPPING ? 0 : mapping.value.field_mappings.length,
                statuses: mapping.value === DEFAULT_IDENTITY_MAPPING ? 0 : mapping.value.status_mappings.length,
              }
            : null,
        lastHealth: health ? formatAffiliateDateTime(health.received_at, locale.timezone) : null,
      }),
    };
  }

  return (
    <Ci4WebhookDocsScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      webhookBaseUrl={webhookBaseUrl}
      urlSource={source}
      local={local}
      readiness={readiness}
    />
  );
}

export function Ci4WebhookDocsScreen({
  user,
  brand,
  webhookBaseUrl,
  urlSource,
  local,
  readiness,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  webhookBaseUrl: string;
  urlSource: string;
  /** Base URL is a local fallback that CI4 can't reach. */
  local: boolean;
  readiness: Readiness;
}) {
  const primaryUrl = `${webhookBaseUrl}/leads`;
  const webhookV2BaseUrl = ci4WebhookV2BaseFromV1(webhookBaseUrl);
  const primaryV2Url = `${webhookV2BaseUrl}/leads`;
  const phpSnippet = buildCi4PhpSnippet(webhookBaseUrl);
  const phpSnippetV2 = buildCi4BearerPhpSnippet(webhookV2BaseUrl);
  const readyCount = readiness ? readiness.checks.filter((c) => c.ok).length : 0;

  const endpoints = (
    <section className={ui.card} aria-labelledby="wh-endpoints">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="wh-endpoints">
          Endpoints
        </h2>
        <span className={ui.cardNote}>All paths are under the base URL above and require the same auth headers.</span>
      </div>
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <caption className="afx-visually-hidden">Integration endpoints</caption>
          <colgroup>
            <col style={{ width: '84px' }} />
            <col style={{ width: '32%' }} />
            <col style={{ width: '72px' }} />
            <col />
            <col style={{ width: '90px' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">Method</th>
              <th scope="col">Path</th>
              <th scope="col">Body</th>
              <th scope="col">Purpose</th>
              <th scope="col">
                <span className="afx-visually-hidden">Copy</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {CI4_WEBHOOK_ENDPOINTS.map((endpoint) => (
              <tr key={`${endpoint.method}:${endpoint.path}`} style={{ cursor: 'default' }}>
                <td>
                  <span className={styles.method}>{endpoint.method}</span>
                </td>
                <td>
                  <code className={`${ui.mono} ${ui.ellipsis}`} title={endpoint.path}>
                    {endpoint.path}
                  </code>
                </td>
                <td>{endpoint.bodyRequired ? 'JSON' : '—'}</td>
                <td className={ui.sub}>{endpoint.summary}</td>
                <td>
                  <CopyButton value={webhookBaseUrl + endpoint.path} className={`${ui.btn} ${ui.btnSm}`} ariaLabel={`Copy ${endpoint.method} ${endpoint.path} URL`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className={ui.cards} aria-label="Integration endpoints">
        {CI4_WEBHOOK_ENDPOINTS.map((endpoint) => (
          <li key={`${endpoint.method}:${endpoint.path}`} className={ui.mCard}>
            <span className={ui.mCardTop}>
              <span className={styles.method}>{endpoint.method}</span>
              <b className={`${ui.mono} ${ui.ellipsis}`}>{endpoint.path}</b>
            </span>
            <span className={ui.sub}>
              {endpoint.bodyRequired ? 'JSON body · ' : ''}
              {endpoint.summary}
            </span>
            <div>
              <CopyButton value={webhookBaseUrl + endpoint.path} className={`${ui.btn} ${ui.btnSm}`} label="Copy URL" />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );

  const auth = (
    <div className={ui.split}>
      <section className={ui.card} aria-labelledby="wh-auth">
        <h2 className={ui.cardTitle} id="wh-auth">
          Header authentication
        </h2>
        <p className={ui.note}>
          Signing string: <code className={ui.mono}>timestamp.requestId.rawBody</code> — then hex HMAC-SHA256 with the integration secret.
        </p>
        <ul className={styles.rows} aria-label="Required request headers">
          {CI4_AUTH_HEADERS.map((header) => (
            <li key={header.name} className={styles.row} style={{ gridTemplateColumns: 'minmax(0, 170px) minmax(0, 1fr)' }}>
              <span className={styles.cellStack}>
                <code>{header.name}</code>
                <span className={ui.sub}>{header.required ? 'Required' : 'Optional'}</span>
              </span>
              <span className={styles.cellStack}>
                <code className={ui.sub}>{header.example}</code>
                <span className={ui.sub}>{header.description}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className={styles.preHead}>
          <b>Header block</b>
          <CopyButton value={HEADER_BLOCK} className={`${ui.btn} ${ui.btnSm}`} />
        </div>
        <pre className={styles.pre} tabIndex={0}>
          {HEADER_BLOCK}
        </pre>
      </section>
      <section className={ui.card} aria-labelledby="wh-auth-v2">
        <h2 className={ui.cardTitle} id="wh-auth-v2">
          Version 2 header authentication
        </h2>
        <p className={ui.note}>
          Same JSON body and validation as version 1. Send the integration secret as a bearer token and a unix timestamp within ±300 seconds.
        </p>
        <ul className={styles.rows} aria-label="Version 2 request headers">
          {CI4_AUTH_HEADERS_V2.map((header) => (
            <li key={header.name} className={styles.row} style={{ gridTemplateColumns: 'minmax(0, 170px) minmax(0, 1fr)' }}>
              <span className={styles.cellStack}>
                <code>{header.name}</code>
                <span className={ui.sub}>{header.required ? 'Required' : 'Optional'}</span>
              </span>
              <span className={styles.cellStack}>
                <code className={ui.sub}>{header.example}</code>
                <span className={ui.sub}>{header.description}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className={styles.preHead}>
          <b>Header block</b>
          <CopyButton value={HEADER_BLOCK_V2} className={`${ui.btn} ${ui.btnSm}`} />
        </div>
        <pre className={styles.pre} tabIndex={0}>
          {HEADER_BLOCK_V2}
        </pre>
      </section>
      <section className={ui.card} aria-labelledby="wh-sig">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="wh-sig">
            Test a signature
          </h2>
          <span className={ui.cardNote}>Runs in your browser — nothing is sent.</span>
        </div>
        <IntegrationSignatureTester />
      </section>
    </div>
  );

  const payload = (
    <section className={ui.card} aria-labelledby="wh-payload">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="wh-payload">
          Payload parameters
        </h2>
        <span className={ui.cardNote}>
          POST /leads body fields. Map CI4 dynamic fields under Integrations → field mappings. Max body 256 KB.
        </span>
      </div>
      <IntegrationPayloadFields fields={CI4_LEAD_PAYLOAD_FIELDS.map((field) => ({ ...field }))} />
    </section>
  );

  const examples = (
    <section className={ui.card} aria-labelledby="wh-examples">
      <h2 className={ui.cardTitle} id="wh-examples">
        Example payloads
      </h2>
      <IntegrationExamples
        examples={[
          {
            id: 'leads',
            label: 'POST /leads',
            note: 'Copy these into your CI4 outbox. Reuse event_id on retries; mint a new X-Request-Id each attempt.',
            code: JSON.stringify(CI4_LEAD_SYNC_PAYLOAD_EXAMPLE, null, 2),
          },
          {
            id: 'events',
            label: 'POST /lead-events',
            note: 'Lifecycle event (sold). Drives accepted caps, WhatsApp and payout updates downstream.',
            code: JSON.stringify(CI4_LEAD_EVENT_PAYLOAD_EXAMPLE, null, 2),
          },
        ]}
      />
      <h3 className={ui.cardTitle} id="wh-php" style={{ marginTop: '1.25rem' }}>
        CI4 PHP example
      </h3>
      <IntegrationExamples
        label="CI4 PHP example"
        examples={[
          {
            id: 'v1',
            label: 'Version 1',
            note: 'HMAC headers. Sign timestamp.requestId.rawBody. Full outbox worker lives in examples/ci4-outbox/.',
            code: phpSnippet,
          },
          {
            id: 'v2',
            label: 'Version 2',
            note: 'Authorization bearer secret plus X-Request-Timestamp. Same JSON body as version 1.',
            code: phpSnippetV2,
          },
        ]}
      />
    </section>
  );

  const responses = (
    <section className={ui.card} aria-labelledby="wh-responses">
      <h2 className={ui.cardTitle} id="wh-responses">
        Responses &amp; retries
      </h2>
      <p className={ui.note}>
        On non-2xx, keep the lead accepted in CI4 and retry from the outbox — never roll back acceptance. Reuse event_id / Idempotency-Key; mint a new X-Request-Id each
        attempt.
      </p>
      <ul className={styles.rows} aria-label="Response codes">
        {CI4_RESPONSES.map((response) => (
          <li key={response.code} className={styles.row} style={{ gridTemplateColumns: '56px minmax(0, 1fr) auto' }}>
            <span className={`${styles.code} ${ui[response.tone]}`}>{response.code}</span>
            <span className={styles.cellStack}>
              <b>{response.meaning}</b>
              <span className={ui.sub}>{response.messages}</span>
            </span>
            <span className={`${ui.pill} ${ui[response.tone]}`}>{response.ci4}</span>
          </li>
        ))}
      </ul>
      <p className={ui.note}>
        Lost track of a call? <code className={ui.mono}>GET /requests/{'{request_id}'}</code> returns status_code, outcome, received_at, duration_ms and error_code. Every
        call also appears in{' '}
        <Link href="/integrations/request-logs" className={ui.cardLink}>
          Request logs
        </Link>{' '}
        (paths are logged without the <code className={ui.mono}>/api</code> prefix).
      </p>
    </section>
  );

  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/integrations"
      user={user}
      crumbs={[{ label: 'Platform' }, { label: 'Integrations', href: '/integrations' }, { label: 'CI4 webhook API' }]}
    >
      <div className={ui.page} data-testid="ci4-webhook-docs">
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>CI4 webhook API</h1>
            <p className={ui.lede}>
              Use version 2 from CodeIgniter 4 with an Authorization bearer key and a request timestamp. Version 1 HMAC header authentication remains available. Data flows CI4 → Affluxa; CI4 remains source of truth for lead acceptance.
            </p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/integrations" className={ui.btn}>
              Integrations
            </Link>
            <Link href="/integrations/request-logs" className={ui.btn}>
              Request logs
            </Link>
          </div>
        </header>

        {local ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>CI4 can&apos;t reach this URL.</b>
            <span>
              {urlSource === 'fallback' ? (
                <>
                  <code className={ui.mono}>AFFLUXA_PUBLIC_APP_URL</code> and <code className={ui.mono}>NEXT_PUBLIC_APP_URL</code> are not set, so the page falls back to
                  the local origin.{' '}
                </>
              ) : (
                <>The base URL points at a local host. </>
              )}
              Set <code className={ui.mono}>AFFLUXA_PUBLIC_APP_URL</code> to the public https origin before pointing production CI4 here.
            </span>
          </div>
        ) : null}

        <div className={ui.split}>
          <section className={ui.card} aria-labelledby="wh-url">
            <div className={ui.cardHead}>
              <h2 className={ui.cardTitle} id="wh-url">
                Webhook URL
              </h2>
            </div>
            <p className={ui.note}>Point your CI4 outbox worker at the primary lead sync endpoint. Issue a key under Integrations first.</p>
            <dl className={ui.kv}>
              <dt>Base URL</dt>
              <dd className={styles.sigOut}>
                <code>{webhookBaseUrl}</code>
                <CopyButton value={webhookBaseUrl} className={`${ui.btn} ${ui.btnSm}`} ariaLabel="Copy base URL" />
              </dd>
              <dt>Primary webhook (POST)</dt>
              <dd className={styles.sigOut}>
                <code>{primaryUrl}</code>
                <CopyButton value={primaryUrl} className={`${ui.btn} ${ui.btnSm}`} ariaLabel="Copy primary webhook URL" />
              </dd>
              <dt>Version 2 base URL</dt>
              <dd className={styles.sigOut}>
                <code>{webhookV2BaseUrl}</code>
                <CopyButton value={webhookV2BaseUrl} className={`${ui.btn} ${ui.btnSm}`} ariaLabel="Copy version 2 base URL" />
              </dd>
              <dt>Version 2 webhook (POST)</dt>
              <dd className={styles.sigOut}>
                <code>{primaryV2Url}</code>
                <CopyButton value={primaryV2Url} className={`${ui.btn} ${ui.btnSm}`} ariaLabel="Copy version 2 webhook URL" />
              </dd>
              <dt>Auth</dt>
              <dd>
                Version 2 sends <code className={ui.mono}>Authorization: Bearer</code> plus <code className={ui.mono}>X-Request-Timestamp</code>. Version 1 keeps HMAC-SHA256 headers — not session cookies.{' '}
                <span className={`${ui.pill} ${ui['tone-draft']}`}>server-to-server</span>
              </dd>
              <dt>Base URL from</dt>
              <dd>
                <code className={ui.mono}>{urlSource === 'fallback' ? 'local fallback' : urlSource}</code>
                <span className={ui.sub}> + {CI4_INTEGRATION_BASE_PATH}</span>
              </dd>
            </dl>
            <p className={ui.note}>
              Prefer <code className={ui.mono}>AFFLUXA_PUBLIC_APP_URL</code> (https public origin) in production so CI4 hits a reachable host. Local fallback uses{' '}
              <code className={ui.mono}>NEXT_PUBLIC_APP_URL</code>.
            </p>
            <ol className={styles.flow} aria-label="Data flow: CI4 outbox, signed HTTPS request, Affluxa ingest, lead and events">
              {FLOW.map((step) => (
                <li key={step.title}>
                  <b>{step.title}</b>
                  {step.detail}
                </li>
              ))}
            </ol>
          </section>

          <section className={ui.card} aria-labelledby="wh-ready">
            <div className={ui.cardHead}>
              <h2 className={ui.cardTitle} id="wh-ready">
                Readiness
              </h2>
              {readiness ? (
                <b className={`${styles.score} ${readyCount === readiness.checks.length ? styles.scoreOk : ''}`}>
                  {readyCount} of {readiness.checks.length} ready
                </b>
              ) : null}
            </div>
            {readiness ? (
              <>
                <form method="get" className={styles.filters} aria-label="Check an integration">
                  <label className={styles.box}>
                    <span>Integration</span>
                    <SearchSelect name="integration" defaultValue={readiness.selectedId}>
                      {readiness.integrations.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name}
                        </option>
                      ))}
                    </SearchSelect>
                  </label>
                  <button type="submit" className={`${ui.btn} ${ui.btnSm}`}>
                    Check
                  </button>
                </form>
                <ul className={styles.checks} aria-label={`Readiness · ${readiness.name}`}>
                  {readiness.checks.map((check) => (
                    <li key={check.title} className={`${styles.checkRow} ${check.ok ? styles.checkOk : ''}`}>
                      <span className={styles.checkIcon} aria-hidden="true">
                        {check.ok ? '✓' : '!'}
                      </span>
                      <span className={styles.checkText}>
                        <b>
                          {check.title}
                          <span className="afx-visually-hidden">{check.ok ? ' — ready' : ' — needs attention'}</span>
                        </b>
                        <span>{check.detail}</span>
                        {check.href && check.action ? (
                          <Link href={check.href} className={ui.cardLink}>
                            {check.action} →
                          </Link>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <div className={ui.emptySm}>
                <b>No integrations yet</b>
                <p>Create one to get a key for CI4.</p>
                <div>
                  <Link href="/integrations/new" className={ui.btnPrimary}>
                    New integration
                  </Link>
                </div>
              </div>
            )}
          </section>
        </div>

        <IntegrationTabs
          label="API reference"
          tabs={[
            { id: 'endpoints', label: 'Endpoints', count: CI4_WEBHOOK_ENDPOINTS.length, panel: endpoints },
            { id: 'authentication', label: 'Authentication', panel: auth },
            { id: 'payload', label: 'Payload', panel: payload },
            { id: 'examples', label: 'Examples', panel: examples },
            { id: 'responses', label: 'Responses', panel: responses },
          ]}
        />
      </div>
    </ClearAdminShell>
  );
}
