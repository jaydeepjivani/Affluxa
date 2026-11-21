import Link from 'next/link';
import { buildTableHref, PaginationBar } from '@affluxa/ui';
import { POSTBACK_MACROS, type PostbackConfig, type PostbackLog } from '@affluxa/shared';
import { requirePortalPage } from '@/lib/affiliate-portal/portal-page';
import {
  listAffiliateOwnLinks,
  listAffiliatePostbackLogs,
  listAffiliatePostbacks,
} from '@/lib/affiliate-portal/portal-service';
import { formatAffiliateDateTime } from '@/lib/affiliates/affiliate-view';
import { firstName, greetingFor } from '@/lib/format';
import { paginateRows, tableHrefFactory } from '@/lib/table-query';
import { POSTBACK_STATUS_TONE, hostOf, templateParts } from '@/lib/postbacks/postback-view';
import {
  MACRO_HELP,
  PORTAL_OUTCOME_TABS,
  POSTBACKS_COPY,
  eventLabel,
  lastSent,
  matchesOutcome,
  postbackKpis,
  postbackSavedMessage,
  portalErrorText,
  scopeLabel,
  toPortalLogRow,
} from '@/lib/affiliate-portal/postbacks-view';
import { PortalShell } from '@/components/portal-shell';
import { PortalPostbackForm, type PortalPostbackFormValues } from '@/components/portal-postback-form';
import { PortalPostbackLogs } from '@/components/portal-postback-logs';
import { PortalPostbackToggleButton } from '@/components/portal-postback-toggle';
import ui from '../../clear-ui.module.css';
import styles from './portal-postbacks.module.css';
import {
  createPortalPostbackAction,
  setPortalPostbackStatusAction,
  updatePortalPostbackAction,
} from './actions';

export type PortalPostbacksParams = {
  new?: string;
  edit?: string;
  saved?: string;
  error?: string;
  outcome?: string;
  page?: string;
};

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const PATH = '/portal/postbacks';
const PAGE_SIZE = '25';

export default async function PortalPostbacksPage({ searchParams }: { searchParams: Promise<PortalPostbacksParams> }) {
  const ctx = await requirePortalPage('affiliate.postbacks.read', PATH);
  const affiliateId = ctx.profile.affiliate_id;
  const [params, configs, logs, links] = await Promise.all([
    searchParams,
    listAffiliatePostbacks(affiliateId),
    listAffiliatePostbackLogs(affiliateId),
    listAffiliateOwnLinks(affiliateId).catch(() => null),
  ]);
  const campaigns = links && links.ok ? links.value.campaigns.map((c) => ({ id: c.campaign_id, name: c.campaign_name })) : [];

  return (
    <PortalPostbacksScreen
      shell={{
        user: ctx.user,
        company: {
          name: ctx.company.name,
          detail: `${campaigns.length} active campaign${campaigns.length === 1 ? '' : 's'} · ${ctx.currency}`,
        },
        brand: ctx.brand,
        greeting: `${greetingFor(ctx.timezone)}, ${firstName(ctx.user.name)}`,
      }}
      params={params}
      affiliateId={affiliateId}
      timezone={ctx.timezone}
      configs={configs}
      logs={logs}
      campaigns={campaigns}
    />
  );
}

function toFormValues(config: PostbackConfig | null): PortalPostbackFormValues {
  if (!config) {
    return {
      id: null,
      name: '',
      campaign_id: null,
      url_template: '',
      fire_on: ['lead.sold'],
      http_method: 'GET',
      status: 'active',
      secret_header_name: null,
      has_secret: false,
    };
  }
  return {
    id: config.id,
    name: config.name,
    campaign_id: config.campaign_id,
    url_template: config.url_template,
    fire_on: [...config.fire_on],
    http_method: config.http_method,
    status: config.status,
    secret_header_name: config.secret_header_name,
    has_secret: config.has_secret,
  };
}

export function PortalPostbacksScreen({
  shell,
  params,
  affiliateId,
  timezone,
  configs,
  logs,
  campaigns,
}: {
  shell: { user: { name: string; email?: string | null }; company: { name: string; detail?: string }; brand: string; greeting: string };
  params: PortalPostbacksParams;
  affiliateId: string;
  timezone: string;
  configs: Result<PostbackConfig[]>;
  /** Newest first, already filtered to this affiliate and redacted by the service. */
  logs: Result<PostbackLog[]>;
  /** Active assignments (picker + scope names). */
  campaigns: Array<{ id: string; name: string }>;
}) {
  const all = configs.ok ? configs.value : [];
  const allLogs = logs.ok ? logs.value : [];
  const campaignNames = new Map(campaigns.map((c) => [c.id, c.name]));
  const configName = new Map(all.map((c) => [c.id, c.name]));
  const kpis = postbackKpis(all, allLogs);
  const saved = postbackSavedMessage(params.saved);

  const editing = params.edit ? all.find((config) => config.id === params.edit) ?? null : null;
  const formOpen = configs.ok && (Boolean(params.new) || Boolean(editing));
  const formError = formOpen && params.error ? portalErrorText(params.error) : null;
  const pageError = params.error && !formOpen ? portalErrorText(params.error) : null;

  const outcome = PORTAL_OUTCOME_TABS.some((tab) => tab.value === params.outcome) ? params.outcome : undefined;
  const filtered = allLogs.filter((log) => matchesOutcome(log, outcome));
  const page = paginateRows(filtered, { page: params.page, pageSize: PAGE_SIZE });
  const rows = page.items.map((log) =>
    toPortalLogRow(log, configName.get(log.postback_config_id) ?? 'Removed endpoint', formatAffiliateDateTime(log.created_at, timezone)),
  );
  const logsByConfig = new Map<string, PostbackLog[]>();
  for (const log of allLogs) {
    const list = logsByConfig.get(log.postback_config_id) ?? [];
    list.push(log);
    logsByConfig.set(log.postback_config_id, list);
  }

  return (
    <PortalShell activeHref={PATH} user={shell.user} company={shell.company} brand={shell.brand} greeting={shell.greeting}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>{POSTBACKS_COPY.title}</h1>
            <p className={ui.lede}>{POSTBACKS_COPY.description}</p>
          </div>
          {configs.ok ? (
            <div className={ui.headerActions}>
              <Link href={`${PATH}?new=1#ppb-form`} className={ui.btnPrimary}>
                + Add endpoint
              </Link>
            </div>
          ) : null}
        </header>

        {saved ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            <b>{saved.title}</b>
            <span>{saved.detail}</span>
            <Link href={PATH} className={ui.dismiss}>
              Dismiss
            </Link>
          </p>
        ) : null}
        {pageError ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Couldn’t save.</b>
            <span>{pageError}</span>
          </div>
        ) : null}

        {!configs.ok ? (
          <div className={ui.errorBox} role="alert">
            <b>Unable to load postbacks</b>
            <p>Your postback settings couldn’t be loaded. Nothing has changed — deliveries keep running. Try again in a moment.</p>
            <p className={ui.sub}>{portalErrorText(configs.error)}</p>
            <Link href={PATH} className={ui.btn} style={{ alignSelf: 'flex-start' }}>
              Retry
            </Link>
          </div>
        ) : (
          <>
            <p className={styles.privacy}>
              <span aria-hidden="true">🔒</span>
              <span>
                <b>Your data only.</b> Postbacks fire for conversions on your own clicks. Lead personal details are never sent — only the
                macros you choose.
              </span>
            </p>

            <details className={styles.help}>
              <summary>Setup help</summary>
              <div className={styles.helpBody}>
                <div>
                  <b>Available macros</b>
                  <dl className={styles.macroList}>
                    {POSTBACK_MACROS.map((macro) => (
                      <FragmentPair key={macro} term={macro} detail={MACRO_HELP[macro]} />
                    ))}
                  </dl>
                </div>
                <div>
                  <b>How it works</b>
                  <ol className={styles.steps}>
                    <li>
                      Pass your click ID into your tracking link as <code>sub1</code> or use the generated <code>click_id</code>.
                    </li>
                    <li>Add an https endpoint and choose which events should fire it.</li>
                    <li>When the buyer accepts or buys the lead, we call your URL with the macros filled in.</li>
                    <li>Each attempt shows up in Delivery history.</li>
                  </ol>
                </div>
              </div>
            </details>

            <div className={ui.kpis}>
              <div className={ui.kpi}>
                <span>Active endpoints</span>
                <b>
                  {kpis.active} / {kpis.total}
                </b>
                <small>you can add more</small>
              </div>
              <div className={ui.kpi}>
                <span>Delivered</span>
                <b>{logs.ok ? kpis.delivered : '—'}</b>
                <small>successful postbacks</small>
              </div>
              <div className={ui.kpi}>
                <span>Delivery rate</span>
                <b>{logs.ok ? kpis.rate : '—'}</b>
                <small>sent requests only</small>
              </div>
              <div className={ui.kpi}>
                <span>Failed attempts</span>
                <b>{logs.ok ? kpis.failed : '—'}</b>
                <small>your server errored or timed out</small>
              </div>
            </div>

            <section className={ui.card} aria-labelledby="ppb-endpoints">
              <div className={ui.cardHead}>
                <h2 className={ui.cardTitle} id="ppb-endpoints">
                  Your endpoints
                </h2>
                <span className={ui.cardNote}>
                  {all.length} endpoint{all.length === 1 ? '' : 's'}
                </span>
              </div>
              {all.length === 0 ? (
                <div className={ui.empty}>
                  <b>No postbacks yet</b>
                  <p>Add an endpoint to get notified in your tracker when your leads are accepted or sold.</p>
                  {!formOpen ? (
                    <Link href={`${PATH}?new=1#ppb-form`} className={ui.btnPrimary}>
                      + Add endpoint
                    </Link>
                  ) : null}
                </div>
              ) : (
                <ul className={styles.endpoints}>
                  {all.map((config) => {
                    const last = lastSent(logsByConfig.get(config.id) ?? []);
                    const active = config.status === 'active';
                    const isEditing = editing?.id === config.id;
                    return (
                      <li key={config.id} className={`${styles.endpoint} ${isEditing ? styles.endpointEditing : ''}`}>
                        <div className={styles.endpointTop}>
                          <b>{config.name}</b>
                          <span className={`${ui.pill} ${ui[POSTBACK_STATUS_TONE[config.status] ?? 'tone-archived']}`}>
                            {active ? 'Active' : 'Paused'}
                          </span>
                        </div>
                        <span className={ui.sub}>
                          {scopeLabel(config.campaign_id, campaignNames)} · {config.http_method} ·{' '}
                          {config.has_secret ? `🔒 ${config.secret_header_name || 'secret set'}` : 'no secret'}
                        </span>
                        <p className={styles.template} title={hostOf(config.url_template)}>
                          {templateParts(config.url_template).map((part, index) => (
                            <span key={index} className={part.macro ? styles.macro : undefined}>
                              {part.text}
                            </span>
                          ))}
                        </p>
                        <span className={styles.events}>
                          <span className={ui.muted}>Fires on</span>
                          {config.fire_on.map((event) => (
                            <span key={event} className={ui.chip}>
                              {eventLabel(event)}
                            </span>
                          ))}
                        </span>
                        <span className={styles.last}>
                          {last ? (
                            <b className={last.outcome === 'success' ? styles.lastOk : styles.lastBad}>
                              {last.outcome === 'success'
                                ? `Last delivered ${formatAffiliateDateTime(last.created_at, timezone)}`
                                : `Last attempt failed · ${formatAffiliateDateTime(last.created_at, timezone)}`}
                            </b>
                          ) : (
                            <span className={ui.muted}>No deliveries yet</span>
                          )}
                        </span>
                        <div className={styles.endpointActions}>
                          {isEditing ? (
                            <span className={ui.eyebrow}>Editing — changes apply to new events</span>
                          ) : (
                            <Link href={`${PATH}?edit=${encodeURIComponent(config.id)}#ppb-form`} className={`${ui.btn} ${ui.btnSm}`}>
                              Edit
                            </Link>
                          )}
                          <form action={setPortalPostbackStatusAction}>
                            <input type="hidden" name="id" value={config.id} />
                            <input type="hidden" name="status" value={active ? 'disabled' : 'active'} />
                            <PortalPostbackToggleButton active={active} name={config.name} />
                          </form>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {formOpen ? (
              <div id="ppb-form">
                <PortalPostbackForm
                  key={editing ? `${editing.id}:${editing.updated_at}` : 'new'}
                  action={editing ? updatePortalPostbackAction : createPortalPostbackAction}
                  initial={toFormValues(editing)}
                  campaigns={campaigns}
                  affiliateId={affiliateId}
                  serverError={formError}
                />
              </div>
            ) : params.edit && !editing ? (
              <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
                <b>Postback not found.</b>
                <span>It may have been removed.</span>
              </div>
            ) : null}

            <section className={ui.card} aria-labelledby="ppb-history">
              <div className={ui.cardHead}>
                <h2 className={ui.cardTitle} id="ppb-history">
                  Delivery history
                </h2>
                <span className={ui.cardNote}>Newest first</span>
              </div>
              {!logs.ok ? (
                <div className={ui.errorBox} role="alert">
                  <b>Delivery history unavailable</b>
                  <p>Your endpoints are fine — only the history couldn’t be loaded.</p>
                </div>
              ) : (
                <>
                  <nav className={ui.tabs} aria-label="Filter by outcome">
                    {PORTAL_OUTCOME_TABS.map((tab) => (
                      <Link
                        key={tab.value || 'all'}
                        className={ui.tab}
                        href={`${buildTableHref(PATH, {}, { outcome: tab.value || undefined })}#ppb-history`}
                        aria-current={(outcome ?? '') === tab.value ? 'page' : undefined}
                      >
                        {tab.label}
                        <span className={ui.tabCount}>{allLogs.filter((log) => matchesOutcome(log, tab.value)).length}</span>
                      </Link>
                    ))}
                  </nav>
                  {rows.length === 0 ? (
                    <div className={ui.emptySm}>
                      {allLogs.length === 0 ? (
                        <>
                          <b>No deliveries yet</b>
                          <p>Once one of your leads is accepted or sold, each postback attempt shows up here.</p>
                        </>
                      ) : (
                        <>
                          <b>No attempts with this result</b>
                          <p>
                            <Link href={`${PATH}#ppb-history`} className={ui.cardLink}>
                              Show all attempts
                            </Link>
                          </p>
                        </>
                      )}
                    </div>
                  ) : (
                    <>
                      <PortalPostbackLogs rows={rows} />
                      {page.totalPages > 1 ? (
                        <div className={ui.pagination}>
                          <PaginationBar
                            page={page.page}
                            totalPages={page.totalPages}
                            total={page.total}
                            pageSize={page.pageSize}
                            hrefForPage={tableHrefFactory(PATH, { outcome })}
                          />
                        </div>
                      ) : null}
                    </>
                  )}
                  <p className={ui.note}>Request URLs and replies are stored redacted — secret-like values show as [REDACTED]. Secrets are never shown.</p>
                </>
              )}
            </section>
          </>
        )}
      </div>
    </PortalShell>
  );
}

function FragmentPair({ term, detail }: { term: string; detail: string }) {
  return (
    <>
      <dt>{term}</dt>
      <dd>{detail}</dd>
    </>
  );
}
