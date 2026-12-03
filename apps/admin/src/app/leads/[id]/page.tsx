import Link from 'next/link';
import { redirect, notFound } from 'next/navigation';
import type { LeadDetail } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { getLeadDetail, leadDynamicFieldsForUi } from '@/lib/leads/lead-service';
import { LEAD_STATUS_TONE, leadPayoutLabel, leadTimeline, regionLabel, trackingEntries } from '@/lib/leads/lead-view';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { LeadHistory } from '@/components/lead-history';
import ui from '../../clear-ui.module.css';
import styles from '../leads.module.css';

type Params = Promise<{ id: string }>;

const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export default async function LeadDetailPage({ params }: { params: Params }) {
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

  const { id } = await params;
  const [result, locale] = await Promise.all([getLeadDetail(id, actorId), loadAdminLocale()]);
  if (!result.ok && result.status === 404) notFound();

  return (
    <LeadDetailScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      result={result}
    />
  );
}

export function LeadDetailScreen({
  user,
  brand,
  timezone,
  result,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  result: { ok: true; value: LeadDetail } | { ok: false; error: string; status?: number };
}) {
  const crumbs = [{ label: 'Traffic' }, { label: 'Leads', href: '/leads' }];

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
            <p className={ui.lede}>Complete projection, dynamic fields, status/payout history. PII access is audited.</p>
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
                <dd className={ui.mono}>{lead.integration_id}</dd>
                <dt>Campaign (external)</dt>
                <dd>{lead.campaign_external_id ?? '—'}</dd>
                <dt>Affiliate (external)</dt>
                <dd>{lead.affiliate_external_id ?? '—'}</dd>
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
              {track.length ? (
                <dl className={ui.kv}>
                  {track.map((entry) => (
                    <div key={entry.key} style={{ display: 'contents' }}>
                      <dt className={ui.mono}>{entry.key}</dt>
                      <dd className={ui.mono}>{entry.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className={ui.note}>—</p>
              )}
            </section>
            <section className={ui.card} aria-labelledby="lead-links">
              <h2 className={ui.cardTitle} id="lead-links">
                Related
              </h2>
              <ul className={ui.list}>
                {lead.campaign_id ? (
                  <li className={ui.listRow}>
                    <span>Campaign</span>
                    <span />
                    <Link className={ui.cardLink} href={`/campaigns/${lead.campaign_id}`}>
                      Open →
                    </Link>
                  </li>
                ) : null}
                {lead.affiliate_id ? (
                  <li className={ui.listRow}>
                    <span>Affiliate</span>
                    <span />
                    <Link className={ui.cardLink} href={`/affiliates/${lead.affiliate_id}`}>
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
