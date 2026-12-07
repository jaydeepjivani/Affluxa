import Link from 'next/link';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { redirect } from 'next/navigation';
import { POSTBACK_MACROS, type PostbackConfig, type PostbackLog } from '@affluxa/shared';
import { listAffiliatePostbackLogs, listAffiliatePostbacks } from '@/lib/affiliate-portal/portal-service';
import { formatAffiliateDateTime } from '@/lib/affiliates/affiliate-view';
import { OUTCOME_TONE, POSTBACK_STATUS_TONE, hostOf, templateParts } from '@/lib/postbacks/postback-view';
import {
  MACRO_HELP,
  OUTCOME_LABEL,
  POSTBACKS_COPY,
  POSTBACKS_LOGS_PATH,
  POSTBACKS_NEW_PATH,
  POSTBACKS_PATH,
  endpointDeliveryRate,
  eventLabel,
  httpTone,
  lastSent,
  latencyText,
  legacyPostbacksRedirect,
  postbackEditPath,
  postbackKpis,
  postbackLogsPath,
  postbackSavedMessage,
  portalErrorText,
  scopeLabel,
} from '@/lib/affiliate-portal/postbacks-view';
import { PortalShell } from '@/components/portal-shell';
import { PortalPostbackToggleButton } from '@/components/portal-postback-toggle';
import ui from '../../clear-ui.module.css';
import styles from './portal-postbacks.module.css';
import { setPortalPostbackStatusAction } from './actions';
import { loadPostbacksPage, type PostbackCampaign, type PostbacksShell } from './load';

export type PortalPostbacksParams = {
  saved?: string;
  error?: string;
  /** Legacy single-page URLs, redirected to /new, /[id] and /logs. */
  new?: string;
  edit?: string;
  outcome?: string;
  page?: string;
};

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const RECENT_LOGS = 5;

export default async function PortalPostbacksPage({ searchParams }: { searchParams: Promise<PortalPostbacksParams> }) {
  const { shell, affiliateId, timezone, campaigns } = await loadPostbacksPage('affiliate.postbacks.read', POSTBACKS_PATH);
  const params = await searchParams;
  const legacy = legacyPostbacksRedirect(params);
  if (legacy) redirect(legacy);
  const [configs, logs] = await Promise.all([listAffiliatePostbacks(affiliateId), listAffiliatePostbackLogs(affiliateId)]);

  return (
    <PortalPostbacksScreen shell={shell} params={params} timezone={timezone} configs={configs} logs={logs} campaigns={campaigns} />
  );
}

export function PortalPostbacksScreen({
  shell,
  params,
  timezone,
  configs,
  logs,
  campaigns,
}: {
  shell: PostbacksShell;
  params: Pick<PortalPostbacksParams, 'saved' | 'error'>;
  timezone: string;
  configs: Result<PostbackConfig[]>;
  /** Newest first, already filtered to this affiliate and redacted by the service. */
  logs: Result<PostbackLog[]>;
  /** Active assignments (scope names). */
  campaigns: PostbackCampaign[];
}) {
  const all = configs.ok ? configs.value : [];
  const allLogs = logs.ok ? logs.value : [];
  const campaignNames = new Map(campaigns.map((c) => [c.id, c.name]));
  const configName = new Map(all.map((c) => [c.id, c.name]));
  const kpis = postbackKpis(all, allLogs);
  const saved = postbackSavedMessage(params.saved);
  const pageError = params.error ? portalErrorText(params.error) : null;
  const when = (iso: string) => formatAffiliateDateTime(iso, timezone);

  const logsByConfig = new Map<string, PostbackLog[]>();
  for (const log of allLogs) {
    const list = logsByConfig.get(log.postback_config_id) ?? [];
    list.push(log);
    logsByConfig.set(log.postback_config_id, list);
  }
  const recent = allLogs.slice(0, RECENT_LOGS);

  return (
    <PortalShell activeHref={POSTBACKS_PATH} user={shell.user} company={shell.company} brand={shell.brand} greeting={shell.greeting}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>{POSTBACKS_COPY.title}</h1>
            <p className={ui.lede}>{POSTBACKS_COPY.description}</p>
          </div>
          {configs.ok ? (
            <div className={ui.headerActions}>
              <Link href={POSTBACKS_LOGS_PATH} className={ui.btn}>
                Delivery logs
              </Link>
              <Link href={POSTBACKS_NEW_PATH} className={ui.btnPrimary}>
                + Add endpoint
              </Link>
            </div>
          ) : null}
        </header>

        {saved ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            <b>{saved.title}</b>
            <span>{saved.detail}</span>
            <Link href={POSTBACKS_PATH} className={ui.dismiss}>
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
            <Link href={POSTBACKS_PATH} className={ui.btn} style={{ alignSelf: 'flex-start' }}>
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
                      <MacroPair key={macro} term={macro} detail={MACRO_HELP[macro]} />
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
                    <li>
                      Each attempt shows up in <Link href={POSTBACKS_LOGS_PATH}>Delivery logs</Link>.
                    </li>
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
                <b className={logs.ok && kpis.rate !== '—' ? styles.ok : undefined}>{logs.ok ? kpis.rate : '—'}</b>
                <small>sent requests only</small>
              </div>
              <div className={ui.kpi}>
                <span>Failed attempts</span>
                <b className={logs.ok && kpis.failed > 0 ? styles.bad : undefined}>{logs.ok ? kpis.failed : '—'}</b>
                <small>your server errored or timed out</small>
              </div>
            </div>

            <section className={styles.section} aria-labelledby="ppb-endpoints">
              <div className={styles.sectionHead}>
                <h2 className={styles.sectionTitle} id="ppb-endpoints">
                  Your endpoints
                </h2>
                <span className={ui.cardNote}>
                  {all.length} endpoint{all.length === 1 ? '' : 's'}
                </span>
              </div>
              {all.length === 0 ? (
                <div className={`${ui.empty} ${styles.emptyCard}`}>
                  <b>No postbacks yet</b>
                  <p>Add an endpoint to get notified in your tracker when your leads are accepted or sold.</p>
                  <Link href={POSTBACKS_NEW_PATH} className={ui.btnPrimary}>
                    + Add endpoint
                  </Link>
                </div>
              ) : (
                <ul className={styles.endpoints}>
                  {all.map((config) => {
                    const configLogs = logsByConfig.get(config.id) ?? [];
                    const last = lastSent(configLogs);
                    const rate = endpointDeliveryRate(configLogs);
                    const active = config.status === 'active';
                    return (
                      <li key={config.id} className={styles.endpoint}>
                        <div className={styles.endpointTop}>
                          <div className={styles.endpointName}>
                            <span className={styles.nameRow}>
                              <b>{config.name}</b>
                              <span className={`${ui.pill} ${ui[POSTBACK_STATUS_TONE[config.status] ?? 'tone-archived']}`}>
                                {active ? 'Active' : 'Paused'}
                              </span>
                            </span>
                            <span className={ui.sub}>
                              {scopeLabel(config.campaign_id, campaignNames)} · {config.http_method} ·{' '}
                              {config.has_secret ? `🔒 ${config.secret_header_name || 'secret set'}` : 'no secret'}
                            </span>
                          </div>
                          <span className={styles.last}>
                            {last ? (
                              <b className={last.outcome === 'success' ? styles.ok : styles.bad}>
                                {last.outcome === 'success'
                                  ? `Last delivered ${when(last.created_at)}`
                                  : `Last attempt failed · ${when(last.created_at)}`}
                              </b>
                            ) : logs.ok ? (
                              <span className={ui.muted}>No deliveries yet</span>
                            ) : null}
                            {rate ? <span className={ui.muted}>{rate}</span> : null}
                          </span>
                        </div>
                        <p className={styles.template} title={hostOf(config.url_template)}>
                          {templateParts(config.url_template).map((part, index) => (
                            <span key={index} className={part.macro ? styles.macro : undefined}>
                              {part.text}
                            </span>
                          ))}
                        </p>
                        <div className={styles.endpointFoot}>
                          <span className={styles.events}>
                            <span className={styles.eventsLabel}>Fires on</span>
                            {config.fire_on.map((event) => (
                              <span key={event} className={`${ui.chip} ${ui.chipAcc}`}>
                                {eventLabel(event)}
                              </span>
                            ))}
                            {(config.fire_on_status ?? []).map((status) => (
                              <span key={status} className={ui.chip}>
                                {status}
                              </span>
                            ))}
                          </span>
                          <div className={styles.endpointActions}>
                            <Link
                              href={postbackLogsPath(config.id)}
                              className={`${ui.btn} ${ui.btnGhost} ${ui.btnSm}`}
                              aria-label={`Delivery logs for ${config.name}`}
                            >
                              Logs
                            </Link>
                            <Link href={postbackEditPath(config.id)} className={`${ui.btn} ${ui.btnSm}`} aria-label={`Edit ${config.name}`}>
                              Edit
                            </Link>
                            <DeleteRecordButton resource="postbacks" id={config.id} name={config.name} kind="postback" />
                            <form action={setPortalPostbackStatusAction}>
                              <input type="hidden" name="id" value={config.id} />
                              <input type="hidden" name="status" value={active ? 'disabled' : 'active'} />
                              <PortalPostbackToggleButton active={active} name={config.name} />
                            </form>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className={ui.card} aria-labelledby="ppb-recent">
              <div className={ui.cardHead}>
                <h2 className={ui.cardTitle} id="ppb-recent">
                  Recent delivery logs <span className={styles.headNote}>Newest first</span>
                </h2>
                <Link href={POSTBACKS_LOGS_PATH} className={ui.cardLink}>
                  View all delivery logs →
                </Link>
              </div>
              {!logs.ok ? (
                <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
                  <b>Delivery logs unavailable</b>
                  <span>Your endpoints are fine — only the logs couldn’t be loaded.</span>
                </div>
              ) : recent.length === 0 ? (
                <p className={ui.note}>No deliveries yet — once one of your leads is accepted or sold, each postback attempt shows up here.</p>
              ) : (
                <ul className={styles.recent}>
                  {recent.map((log) => (
                    <li key={log.id} className={styles.recentRow}>
                      <span className={`${ui.pill} ${ui[OUTCOME_TONE[log.outcome] ?? 'tone-archived']}`}>
                        {OUTCOME_LABEL[log.outcome] ?? log.outcome}
                      </span>
                      <b className={ui.ellipsis}>{eventLabel(log.event_type)}</b>
                      <span className={`${ui.muted} ${ui.ellipsis} ${styles.recentCfg}`}>
                        {configName.get(log.postback_config_id) ?? 'Removed endpoint'}
                      </span>
                      <b className={`${ui.mono} ${styles[httpTone(log.response_status)]}`}>{log.response_status ?? '—'}</b>
                      <span className={`${ui.mono} ${ui.muted}`}>{latencyText(log.latency_ms)}</span>
                      <span className={`${ui.muted} ${styles.recentWhen}`}>{when(log.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </PortalShell>
  );
}

function MacroPair({ term, detail }: { term: string; detail: string }) {
  return (
    <>
      <dt>{term}</dt>
      <dd>{detail}</dd>
    </>
  );
}
