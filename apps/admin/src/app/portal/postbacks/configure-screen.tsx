import Link from 'next/link';
import type { PostbackConfig, PostbackLog } from '@affluxa/shared';
import { formatAffiliateDateTime } from '@/lib/affiliates/affiliate-view';
import { OUTCOME_TONE } from '@/lib/postbacks/postback-view';
import {
  OUTCOME_LABEL,
  POSTBACKS_NEW_PATH,
  POSTBACKS_PATH,
  eventLabel,
  portalErrorText,
  postbackEditPath,
  postbackLogsPath,
} from '@/lib/affiliate-portal/postbacks-view';
import { PortalShell } from '@/components/portal-shell';
import { PortalPostbackForm, type PortalPostbackFormValues } from '@/components/portal-postback-form';
import ui from '../../clear-ui.module.css';
import styles from './portal-postbacks.module.css';
import { createPortalPostbackAction, updatePortalPostbackAction } from './actions';
import type { PostbackCampaign, PostbacksShell } from './load';

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const RECENT_ATTEMPTS = 4;

export function toFormValues(config: PostbackConfig | null): PortalPostbackFormValues {
  if (!config) {
    return {
      id: null,
      name: '',
      campaign_id: null,
      url_template: '',
      fire_on: ['lead.accepted'],
      fire_on_status: ['sold'],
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
    fire_on_status: [...(config.fire_on_status ?? [])],
    http_method: config.http_method,
    status: config.status,
    secret_header_name: config.secret_header_name,
    has_secret: config.has_secret,
  };
}

/**
 * Configure endpoint: /portal/postbacks/new (editId null) or /portal/postbacks/[id].
 * `configs` is the affiliate's own (redacted) list; the edited one is looked up in it, so
 * another affiliate's ID is simply "not found".
 */
export function PortalPostbackConfigureScreen({
  shell,
  editId,
  error,
  affiliateId,
  timezone,
  configs,
  logs,
  campaigns,
}: {
  shell: PostbacksShell;
  /** null = add a new endpoint. */
  editId: string | null;
  /** ?error= from a refused save. */
  error?: string;
  affiliateId: string;
  timezone: string;
  configs: Result<PostbackConfig[]>;
  /** Newest first, this affiliate only, redacted (edit only: recent attempts). */
  logs: Result<PostbackLog[]> | null;
  campaigns: PostbackCampaign[];
}) {
  const editing = editId && configs.ok ? configs.value.find((config) => config.id === editId) ?? null : null;
  const notFound = Boolean(editId) && configs.ok && !editing;
  const title = editId ? (editing ? `Edit “${editing.name}”` : 'Edit endpoint') : 'Add endpoint';
  const description = editId
    ? 'Update where and when we call your tracker. Changes apply to new events.'
    : 'Tell us where to send conversions from your clicks. It fires on the next matching event.';
  const selfPath = editId ? postbackEditPath(editId) : POSTBACKS_NEW_PATH;
  const attempts = editing && logs?.ok ? logs.value.filter((log) => log.postback_config_id === editing.id).slice(0, RECENT_ATTEMPTS) : [];

  return (
    <PortalShell activeHref={POSTBACKS_PATH} user={shell.user} company={shell.company} brand={shell.brand} greeting={shell.greeting}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <Link href={POSTBACKS_PATH} className={`${ui.back} ${ui.muted}`}>
              ← Back to postbacks
            </Link>
            <h1 className={ui.title}>{title}</h1>
            <p className={ui.lede}>{description}</p>
          </div>
        </header>

        {!configs.ok ? (
          <div className={ui.errorBox} role="alert">
            <b>Unable to load postbacks</b>
            <p>Your postback settings couldn’t be loaded. Nothing has changed — deliveries keep running. Try again in a moment.</p>
            <p className={ui.sub}>{portalErrorText(configs.error)}</p>
            <Link href={selfPath} className={ui.btn} style={{ alignSelf: 'flex-start' }}>
              Retry
            </Link>
          </div>
        ) : notFound ? (
          <div className={ui.errorBox} role="alert">
            <b>Postback not found.</b>
            <p>It may have been removed.</p>
            <Link href={POSTBACKS_PATH} className={ui.btn} style={{ alignSelf: 'flex-start' }}>
              Back to postbacks
            </Link>
          </div>
        ) : (
          <PortalPostbackForm
            key={editing ? `${editing.id}:${editing.updated_at}` : 'new'}
            action={editing ? updatePortalPostbackAction : createPortalPostbackAction}
            initial={toFormValues(editing)}
            campaigns={campaigns}
            affiliateId={affiliateId}
            serverError={error ? portalErrorText(error) : null}
            aside={
              editing ? (
                <section className={ui.card} aria-labelledby="ppb-attempts">
                  <div className={ui.cardHead}>
                    <h2 className={ui.cardTitle} id="ppb-attempts">
                      Recent attempts
                    </h2>
                    <Link href={postbackLogsPath(editing.id)} className={ui.cardLink}>
                      All logs →
                    </Link>
                  </div>
                  {logs && !logs.ok ? (
                    <p className={ui.note}>Delivery logs unavailable — only the logs couldn’t be loaded.</p>
                  ) : attempts.length === 0 ? (
                    <p className={ui.note}>No deliveries yet</p>
                  ) : (
                    <ul className={styles.attempts}>
                      {attempts.map((log) => (
                        <li key={log.id}>
                          <span className={`${ui.pill} ${ui[OUTCOME_TONE[log.outcome] ?? 'tone-archived']}`}>
                            {OUTCOME_LABEL[log.outcome] ?? log.outcome}
                          </span>
                          <span className={ui.ellipsis}>{eventLabel(log.event_type)}</span>
                          <span className={ui.muted}>{formatAffiliateDateTime(log.created_at, timezone)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ) : null
            }
          />
        )}
      </div>
    </PortalShell>
  );
}
