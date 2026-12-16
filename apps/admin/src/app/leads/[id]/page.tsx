import Link from 'next/link';
import { redirect, notFound } from 'next/navigation';
import type { LeadDetail } from '@affluxa/shared';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { requirePermission, sessionAllows } from '@/lib/auth/authorize';
import { updateLeadPayoutAction } from '../actions';
import { EMPTY_ATTRIBUTION, loadClickAttributions, overlayStoredAttribution, type ClickAttribution } from '@/lib/leads/lead-attribution';
import { loadRecordNames } from '@/lib/analytics/record-names';
import { getLeadDetail, leadDynamicFieldsForUi, type LeadDetailResult } from '@/lib/leads/lead-service';
import { LEAD_STATUS_TONE, leadPayoutLabel, leadPostbackAttempts, leadTimeline, regionLabel, trackingEntries, type LeadPostbackAttempt, type LeadPrimeGap } from '@/lib/leads/lead-view';
import { OUTCOME_TONE, latencyLabel } from '@/lib/postbacks/postback-view';
import { listPostbackConfigs, listPostbackLogs } from '@/lib/postbacks/postback-service';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { LeadHistory } from '@/components/lead-history';
import { AttributionBlock, CopyId, TextBlock, TrackingStack, attributionFor } from '../lead-identity';
import ui from '../../clear-ui.module.css';
import styles from '../leads.module.css';

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ error?: string; saved?: string }>;

const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

function MissingRequirements({ gap }: { gap: LeadPrimeGap }) {
  return (
    <div className={ui.page}>
      <Link href="/leads" className={ui.back}>
        ← Back to leads
      </Link>
      <header className={ui.headerText}>
        <h1 className={ui.title}>
          Lead <span className={ui.mono}>{gap.external_lead_id}</span>
        </h1>
        <p className={ui.lede}>This lead is saved. It stays closed until the items below are present.</p>
      </header>
      <section className={ui.card} aria-labelledby="lead-missing">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="lead-missing">
            These are the prime requirements which are missing
          </h2>
        </div>
        <dl className={ui.kv}>
          <dt>CRM lead id</dt>
          <dd className={ui.mono}>{gap.external_lead_id}</dd>
          <dt>Affluxa lead</dt>
          <dd className={ui.mono}>{gap.id}</dd>
          <dt>Status</dt>
          <dd>{cap(gap.status)}</dd>
        </dl>
        <ul className={styles.gapList}>
          {gap.missing.map((item) => (
            <li key={item.label}>
              <b>{item.label}</b>
              <span>{item.detail}</span>
            </li>
          ))}
        </ul>
        <Link href="/leads" className={`${ui.btnPrimary} ${styles.gapBack}`}>
          Go back to leads
        </Link>
      </section>
    </div>
  );
}

export default async function LeadDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  let actorId: string;
  let profile;
  try {
    profile = await requirePermission('leads.read');
    actorId = profile.id;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const [{ id }, query] = await Promise.all([params, searchParams]);
  const notice = query.error
    ? { kind: 'error' as const, text: query.error }
    : query.saved === 'payout'
      ? { kind: 'saved' as const, text: 'Payout updated. History, the audit log, and partner postbacks were written.' }
      : null;
  const [result, locale] = await Promise.all([getLeadDetail(id, actorId), loadAdminLocale()]);
  if (!result.ok && !result.gap && result.status === 404) notFound();
  const attributions = result.ok ? await loadClickAttributions([result.value.tracking.click_id]) : {};
  let attribution = result.ok ? attributionFor(result.value.tracking.click_id, attributions) : EMPTY_ATTRIBUTION;
  if (result.ok) {
    const stored = await loadRecordNames(
      result.value.affiliate_id ? [result.value.affiliate_id] : [],
      result.value.campaign_id ? [result.value.campaign_id] : [],
    );
    attribution = overlayStoredAttribution(attribution, result.value, {
      campaigns: new Map(stored.campaigns.map((row) => [row.id, { name: row.name, shortCode: null }])),
      partners: new Map(stored.affiliates.map((row) => [row.id, { name: row.name, shortCode: null }])),
    });
  }
  let postbacks: LeadPostbackAttempt[] = [];
  if (result.ok && result.value.external_lead_id) {
    const [logsResult, configsResult] = await Promise.all([
      listPostbackLogs({ external_lead_id: result.value.external_lead_id }),
      listPostbackConfigs(),
    ]);
    if (logsResult.ok) {
      const names = new Map((configsResult.ok ? configsResult.value : []).map((config) => [config.id, config.name]));
      postbacks = leadPostbackAttempts(logsResult.value, names);
    }
  }

  return (
    <LeadDetailScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      result={result}
      attribution={attribution}
      postbacks={postbacks}
      canManage={sessionAllows(profile, 'leads.manage')}
      notice={notice}
    />
  );
}

export function LeadDetailScreen({
  user,
  brand,
  timezone,
  result,
  attribution = EMPTY_ATTRIBUTION,
  postbacks = [],
  canManage = false,
  notice = null,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  result: LeadDetailResult;
  attribution?: ClickAttribution;
  postbacks?: LeadPostbackAttempt[];
  canManage?: boolean;
  notice?: { kind: 'error' | 'saved'; text: string } | null;
}) {
  const crumbs = [{ label: 'Traffic' }, { label: 'Leads', href: '/leads' }];

  if (!result.ok && result.gap) {
    return (
      <ClearAdminShell brand={brand} activeHref="/leads" user={user} crumbs={[...crumbs, { label: result.gap.external_lead_id }]}>
        <MissingRequirements gap={result.gap} />
      </ClearAdminShell>
    );
  }

  if (!result.ok) {
    return (
      <ClearAdminShell brand={brand} activeHref="/leads" user={user} crumbs={[...crumbs, { label: 'Lead' }]}>
        <div className={ui.page}>
          <Link href="/leads" className={ui.back}>
            ← Back to leads
          </Link>
          <h1 className={ui.title}>Lead</h1>
          <div className={ui.errorBox} role="alert">
            <b>Unable to load lead</b>
            <p>{result.error}</p>
          </div>
        </div>
      </ClearAdminShell>
    );
  }

  const lead = result.value;
  const fields = leadDynamicFieldsForUi(lead);
  const when = (iso: string | null) => (iso ? formatAffiliateDateTime(iso, timezone) : '—');
  const track = trackingEntries(lead.tracking);
  const timeline = leadTimeline(lead).map((entry) => ({ ...entry, when: when(entry.occurredAt) }));

  return (
    <ClearAdminShell brand={brand} activeHref="/leads" user={user} crumbs={[...crumbs, { label: lead.external_lead_id }]}>
      <div className={ui.page}>
        <Link href="/leads" className={ui.back}>
          ← Back to leads
        </Link>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <div className={ui.titleRow}>
              <h1 className={ui.title}>
                Lead <span className={ui.mono}>{lead.external_lead_id}</span>
              </h1>
              <span className={`${ui.pill} ${ui.pillLg} ${ui[LEAD_STATUS_TONE[lead.status] ?? 'tone-archived']}`}>{cap(lead.status)}</span>
            </div>
            <p className={ui.lede}>
              <CopyId value={lead.id} label="Copy Affluxa lead id" />
            </p>
          </div>
          <div className={ui.headerActions}>
            <DeleteRecordButton resource="leads" id={lead.id} name={lead.external_lead_id} kind="lead" redirectTo="/leads" />
          </div>
        </header>
        <div className={styles.audited} role="status">
          <b>Audited view</b>
          <span>
            Opening this lead wrote <span className={ui.mono}>lead.view</span> to the audit log.
          </span>
        </div>

        <section className={ui.card} aria-labelledby="lead-attribution">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="lead-attribution">
              Attribution
            </h2>
            <span className={ui.cardNote}>Resolved from the click id on this lead</span>
          </div>
          <div className={styles.attrib}>
            <TextBlock label="CRM lead id" value={lead.external_lead_id} copyLabel="Copy CRM lead id" />
            <TextBlock label="Affluxa lead" value={lead.id} copyLabel="Copy Affluxa lead id" />
            <AttributionBlock
              label="Campaign"
              entity={attribution.campaign}
              href={attribution.campaign ? `/campaigns/${attribution.campaign.id}` : undefined}
            />
            <AttributionBlock
              label="Partner"
              entity={attribution.partner}
              href={attribution.partner ? `/affiliates/${attribution.partner.id}` : undefined}
            />
            <AttributionBlock
              label="Rotator"
              entity={attribution.rotator}
              href={attribution.rotator ? `/rotators/${attribution.rotator.id}` : undefined}
            />
            <AttributionBlock label="Destination" entity={attribution.destination} />
            <TextBlock label="CRM campaign" value={lead.campaign_external_id} copyLabel="Copy CRM campaign id" />
            <TextBlock label="CRM affiliate" value={lead.affiliate_external_id} copyLabel="Copy CRM affiliate id" />
          </div>
        </section>

        <section className={ui.card} aria-labelledby="lead-postbacks">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="lead-postbacks">
              Postbacks
            </h2>
            <span className={ui.cardNote}>{postbacks.length ? `${postbacks.length} attempt${postbacks.length === 1 ? '' : 's'}` : 'None for this lead'}</span>
          </div>
          {postbacks.length === 0 ? (
            <div className={ui.emptySm}>
              <b>No postback attempts</b>
              <p>Fired postbacks for this lead appear here with the URL that was sent.</p>
            </div>
          ) : (
            <div className={styles.fired}>
              {postbacks.map((row) => (
                <article key={row.id} className={styles.firedRow}>
                  <div className={ui.titleRow}>
                    <b>{row.name}</b>
                    <span className={`${ui.pill} ${ui[OUTCOME_TONE[row.outcome] ?? 'tone-archived']}`}>{row.outcome}</span>
                  </div>
                  <p className={ui.note}>
                    {row.method} · {row.eventType}
                    {row.leadStatus ? ` · status ${row.leadStatus}` : ''} · attempt {row.attempt}
                    {row.httpStatus != null ? ` · HTTP ${row.httpStatus}` : ''}
                    {row.latencyMs != null ? ` · ${latencyLabel(row.latencyMs)}` : ''}
                    {' · '}
                    {when(row.occurredAt)}
                  </p>
                  <p className={styles.firedUrl}>{row.url}</p>
                  {row.error ? <p className={styles.filtered}>{row.error}</p> : null}
                  {row.responseBody ? <p className={ui.note}>{row.responseBody}</p> : null}
                  <Link className={ui.cardLink} href={`/postbacks/logs?config=${row.configId}`}>
                    Dispatch logs →
                  </Link>
                </article>
              ))}
            </div>
          )}
        </section>

        <div className={ui.split}>
          <div className={ui.col}>
            <section className={ui.card} aria-labelledby="lead-summary">
              <h2 className={ui.cardTitle} id="lead-summary">
                Summary
              </h2>
              <dl className={ui.kv}>
                <dt>Status</dt>
                <dd>{lead.status}</dd>
                <dt>Integration</dt>
                <dd>
                  <CopyId value={lead.integration_id} label="Copy integration id" />
                </dd>
                <dt>Click id</dt>
                <dd>{lead.tracking.click_id ? <CopyId value={lead.tracking.click_id} label="Copy click id" /> : '-'}</dd>
                <dt>Region / Country</dt>
                <dd>{regionLabel(lead, ' / ')}</dd>
                <dt>Occurred</dt>
                <dd>{when(lead.source_occurred_at)}</dd>
                <dt>Accepted / sold</dt>
                <dd>
                  {when(lead.accepted_at)} / {when(lead.sold_at)}
                </dd>
                <dt>Last event</dt>
                <dd>
                  <span className={ui.mono}>{lead.last_event_id ?? '—'}</span> @ {when(lead.last_event_occurred_at)}
                </dd>
              </dl>
            </section>

            <LeadHistory
              timeline={timeline}
              tabs={[
                {
                  key: 'status',
                  label: 'Status',
                  head: ['From', 'To', 'Event', 'Occurred'],
                  rows: lead.status_history.map((row) => ({ id: row.id, cells: [row.from_status ?? '—', row.to_status, row.event_id, when(row.occurred_at)] })),
                  emptyTitle: 'No status history',
                  emptyDetail: 'Events append immutable history.',
                },
                {
                  key: 'payout',
                  label: 'Payout',
                  head: ['Payout', 'Currency', 'Event', 'Occurred'],
                  rows: lead.payout_history.map((row) => ({ id: row.id, cells: [String(row.payout), row.currency ?? '—', row.event_id, when(row.occurred_at)] })),
                  emptyTitle: 'No payout history',
                  emptyDetail: 'Payout updates appear here.',
                },
                {
                  key: 'filter',
                  label: 'Filter logs',
                  head: ['Reason', 'Event', 'Occurred'],
                  rows: lead.filter_logs.map((row) => ({ id: row.id, cells: [row.filter_reason, row.event_id, when(row.occurred_at)] })),
                  emptyTitle: 'No filter logs',
                  emptyDetail: 'Filtered events record reasons here.',
                },
              ]}
            />

            <section className={ui.card} aria-labelledby="lead-fields">
              <div className={ui.cardHead}>
                <h2 className={ui.cardTitle} id="lead-fields">
                  Dynamic fields
                </h2>
                <span className={ui.cardNote}>Campaign-specific fields · {fields.length}</span>
              </div>
              {fields.length === 0 ? (
                <div className={ui.emptySm}>
                  <b>No dynamic fields</b>
                  <p>fields JSONB is empty.</p>
                </div>
              ) : (
                <dl className={styles.fields} aria-label="Campaign-specific fields">
                  {fields.map((entry) => (
                    <div key={entry.key} style={{ display: 'contents' }}>
                      <dt>{entry.key}</dt>
                      <dd>{entry.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          </div>

          <div className={ui.col}>
            <section className={ui.card} aria-labelledby="lead-payout">
              <h2 className={ui.cardTitle} id="lead-payout">
                Payout
              </h2>
              <b className={styles.bigPay}>{leadPayoutLabel(lead)}</b>
              {notice ? (
                notice.kind === 'error' ? (
                  <div className={ui.errorBox} role="alert">
                    <b>Payout was not updated</b>
                    <p>{notice.text}</p>
                  </div>
                ) : (
                  <div className={ui.noteBox} role="status">
                    <span>Saved</span>
                    <p>{notice.text}</p>
                  </div>
                )
              ) : null}
              {canManage ? (
                <form action={updateLeadPayoutAction} className={styles.payoutForm}>
                  <input type="hidden" name="id" value={lead.id} />
                  <div className={styles.payoutRow}>
                    <label className={ui.field}>
                      Amount
                      <input
                        className={ui.input}
                        name="payout"
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        required
                        defaultValue={lead.payout ?? ''}
                        aria-label="Payout amount"
                      />
                    </label>
                    <label className={ui.field}>
                      Currency
                      <input
                        className={ui.input}
                        name="currency"
                        maxLength={3}
                        required
                        defaultValue={lead.currency ?? 'USD'}
                        aria-label="Payout currency"
                      />
                    </label>
                  </div>
                  <label className={ui.field}>
                    Note
                    <input className={ui.input} name="note" maxLength={500} placeholder="Why this payout changed" aria-label="Payout note" />
                  </label>
                  <button className={ui.btnPrimary} type="submit">
                    Update payout
                  </button>
                  <p className={ui.note}>
                    Saves this amount on the lead, appends payout history, writes the audit log, and fires payout postbacks.
                  </p>
                </form>
              ) : null}
              {lead.filter_reason ? (
                <p className={styles.filtered}>
                  <b>Filtered:</b> {lead.filter_reason}
                </p>
              ) : (
                <p className={ui.note}>Filter reason: —</p>
              )}
            </section>
            <section className={ui.card} aria-labelledby="lead-tracking">
              <div className={ui.cardHead}>
                <h2 className={ui.cardTitle} id="lead-tracking">
                  Tracking
                </h2>
                <span className={ui.cardNote}>{track.length ? `${track.length} values` : 'No tracking data'}</span>
              </div>
              <TrackingStack entries={track} />
            </section>
            <section className={ui.card} aria-labelledby="lead-links">
              <h2 className={ui.cardTitle} id="lead-links">
                Related
              </h2>
              <ul className={ui.list}>
                {attribution.campaign ? (
                  <li className={ui.listRow}>
                    <span>Campaign</span>
                    <span className={styles.full}>{attribution.campaign.name}</span>
                    <Link className={ui.cardLink} href={`/campaigns/${attribution.campaign.id}`}>
                      Open →
                    </Link>
                  </li>
                ) : null}
                {attribution.partner ? (
                  <li className={ui.listRow}>
                    <span>Partner</span>
                    <span className={styles.full}>{attribution.partner.name}</span>
                    <Link className={ui.cardLink} href={`/affiliates/${attribution.partner.id}`}>
                      Open →
                    </Link>
                  </li>
                ) : null}
                {attribution.rotator ? (
                  <li className={ui.listRow}>
                    <span>Rotator</span>
                    <span className={styles.full}>{attribution.rotator.name}</span>
                    <Link className={ui.cardLink} href={`/rotators/${attribution.rotator.id}`}>
                      Open →
                    </Link>
                  </li>
                ) : null}
                <li className={ui.listRow}>
                  <span>Integration</span>
                  <span />
                  <Link className={ui.cardLink} href={`/integrations/${lead.integration_id}`}>
                    Open →
                  </Link>
                </li>
              </ul>
            </section>
          </div>
        </div>
      </div>
    </ClearAdminShell>
  );
}
