import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CAMPAIGN_STATUSES } from '@affluxa/shared';
import { requirePermission, sessionAllows } from '@/lib/auth/authorize';
import { getCampaign } from '@/lib/campaigns/campaign-service';
import { campaignHostLabel, capsLabel, nextStatuses, payoutLabel, runWindow, toneClassName, toServerLocalInput } from '@/lib/campaigns/campaign-view';
import { listAssignments } from '@/lib/affiliate-campaigns/assignment-service';
import { listProfiles } from '@/lib/campaign-parameters/parameter-service';
import { listLandingPages } from '@/lib/landing-pages/landing-page-service';
import {
  formatAffiliateDate,
  formatAffiliateDateTime,
  loadAdminLocale,
  loadResourceActivity,
  type AffiliateActivity,
} from '@/lib/affiliates/affiliate-view';
import { ActivityLogTable } from '@/components/activity-log-table';
import { CampaignForm } from '@/components/campaign-form';
import { CampaignLifecycle } from '@/components/campaign-lifecycle';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { ClearStatusPill } from '@/components/clear-status-pill';
import ui from '../../clear-ui.module.css';
import styles from '../campaigns.module.css';
import { listTrackingDomains } from '@/lib/tracking-domains/domain-service';
import { setCampaignStatusAction, updateCampaignAction } from '../actions';

type Query = { error?: string; saved?: string };

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
};

/** Counts of things attached to the campaign; null where a count can't be loaded. */
export type LinkedCounts = { assignments: number | null; activeAssignments: number | null; profiles: number | null; landingPages: number | null };

async function loadLinkedCounts(campaignId: string): Promise<LinkedCounts> {
  const safe = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    try {
      return await fn();
    } catch {
      return null;
    }
  };
  const [assignments, profiles, landingPages] = await Promise.all([
    safe(() => listAssignments({ campaign_id: campaignId })),
    safe(() => listProfiles(campaignId)),
    safe(() => listLandingPages({ campaign_id: campaignId })),
  ]);
  return {
    assignments: assignments?.ok ? assignments.value.length : null,
    activeAssignments: assignments?.ok ? assignments.value.filter((row) => row.status === 'active').length : null,
    profiles: profiles?.ok ? profiles.value.length : null,
    landingPages: landingPages?.ok ? landingPages.value.length : null,
  };
}

export default async function CampaignDetailPage({
  params,
  searchParams,
}: PageProps) {
  let profile;
  try {
    profile = await requirePermission('campaigns.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const { id } = await params;
  const query = await searchParams;
  const [result, locale, domains] = await Promise.all([
    getCampaign(id),
    loadAdminLocale(),
    listTrackingDomains().catch(() => ({ ok: false as const, error: 'unavailable' })),
  ]);
  let canAudit = false;
  try {
    canAudit = sessionAllows(profile, 'audit.read');
  } catch {
    canAudit = false;
  }
  const [linked, activity] = result.ok
    ? await Promise.all([
        loadLinkedCounts(result.value.id),
        canAudit ? loadResourceActivity('campaign', result.value.id, locale.timezone) : Promise.resolve(null),
      ])
    : [null, null];

  return (
    <CampaignDetailScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      query={query}
      result={result}
      linked={linked}
      activity={activity}
      now={new Date().toISOString()}
      domains={
        domains.ok
          ? domains.value
              .filter((row) => row.status !== 'disabled' || row.id === (result.ok ? result.value.tracking_domain_id : null))
              .map((row) => ({ id: row.id, hostname: row.hostname, status: row.status }))
          : []
      }
    />
  );
}

export function CampaignDetailScreen({
  user,
  brand,
  timezone,
  query,
  result,
  linked,
  activity,
  now,
  domains = [],
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  query: Query;
  result: Awaited<ReturnType<typeof getCampaign>>;
  linked: LinkedCounts | null;
  /** Audit entries; null when the viewer may not read the audit log. */
  activity: AffiliateActivity[] | null;
  now: string;
  domains?: { id: string; hostname: string; status: string }[];
}) {
  const crumbs = [{ label: 'Campaigns', href: '/campaigns' }];

  if (!result.ok) {
    return (
      <ClearAdminShell brand={brand} activeHref="/campaigns" user={user} crumbs={[...crumbs, { label: 'Campaign' }]}>
        <div className={ui.page}>
          <Link href="/campaigns" className={ui.back}>
            ← Back
          </Link>
          <h1 className={ui.title}>Campaign</h1>
          <div className={ui.errorBox} role="alert">
            <b>Campaign unavailable</b>
            <p>{result.error}</p>
          </div>
        </div>
      </ClearAdminShell>
    );
  }

  const campaign = result.value;
  const win = runWindow(campaign, new Date(now));
  const next = nextStatuses(campaign.status);
  const date = (iso: string | null) => (iso ? formatAffiliateDateTime(iso, timezone) : null);
  const banner = query.error
    ? { ok: false, title: 'Action failed', text: query.error }
    : query.saved
      ? { ok: true, title: 'Changes saved.', text: 'The change was written to the audit log.' }
      : null;
  const missing = [
    linked?.activeAssignments === 0 ? 'no active affiliate assignment' : null,
    linked?.landingPages === 0 ? 'no landing page' : null,
    linked?.profiles === 0 ? 'no parameter profile' : null,
  ].filter(Boolean);
  const count = (value: number | null | undefined) => (value == null ? '—' : value);

  return (
    <ClearAdminShell brand={brand} activeHref="/campaigns" user={user} crumbs={[...crumbs, { label: campaign.name }]}>
      <div className={ui.page}>
        <Link href="/campaigns" className={ui.back}>
          ← Back to list
        </Link>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <div className={ui.titleRow}>
              <h1 className={ui.title}>{campaign.name}</h1>
              <ClearStatusPill status={campaign.status} large />
            </div>
            <p className={ui.meta}>
              <span>Host: {campaignHostLabel(campaign.hostname)}</span>
              <span>Status: {campaign.status}</span>
              <span>
                External ID <span className={ui.mono}>{campaign.external_campaign_id ?? '—'}</span>
              </span>
              <span>
                Public code <span className={ui.mono}>{campaign.short_code ?? '—'}</span>
              </span>
              <span>Created {formatAffiliateDate(campaign.created_at, timezone)}</span>
              <span className={ui.mono}>{campaign.id.slice(0, 8)}</span>
            </p>
          </div>
          <div className={ui.headerActions}>
            <DeleteRecordButton resource="campaigns" id={campaign.id} name={campaign.name} kind="campaign" redirectTo="/campaigns" />
          </div>
        </header>

        {banner ? (
          <div className={`${ui.banner} ${banner.ok ? ui.bannerOk : ui.bannerBad}`} role={banner.ok ? 'status' : 'alert'}>
            <b>{banner.title}</b>
            <span>{banner.text}</span>
            <Link href={`/campaigns/${campaign.id}`} className={ui.dismiss}>
              Dismiss
            </Link>
          </div>
        ) : null}

        <div className={ui.split}>
          <div className={ui.col}>
            <CampaignForm
              key={`${campaign.updated_at}-${campaign.status}`}
              action={updateCampaignAction}
              campaign={campaign}
              submitLabel="Save changes"
              localDates={{ starts_at: toServerLocalInput(campaign.starts_at), ends_at: toServerLocalInput(campaign.ends_at) }}
              footerNote={`Last change ${formatAffiliateDate(campaign.updated_at, timezone)}`}
              domains={domains}
            />
          </div>

          <div className={ui.col}>
            <section className={ui.card} aria-labelledby="cmp-lifecycle">
              <h2 className={ui.cardTitle} id="cmp-lifecycle">
                Lifecycle
              </h2>
              <ol className={styles.flow} aria-label="Status flow">
                {CAMPAIGN_STATUSES.map((status, index) => (
                  <li key={status} style={{ display: 'contents' }}>
                    <span
                      className={[
                        styles.flowStep,
                        status === campaign.status ? `${styles.flowCurrent} ${ui[toneClassName(status)]}` : '',
                        next.includes(status) ? styles.flowReachable : '',
                      ].join(' ')}
                      aria-current={status === campaign.status ? 'step' : undefined}
                    >
                      {status.charAt(0).toUpperCase() + status.slice(1)}
                    </span>
                    {index < CAMPAIGN_STATUSES.length - 1 ? (
                      <span className={styles.flowArrow} aria-hidden="true">
                        {index === 1 ? '⇄' : '→'}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ol>
              <CampaignLifecycle action={setCampaignStatusAction} campaignId={campaign.id} campaignName={campaign.name} current={campaign.status} />
              <p className={ui.note}>
                {campaign.status === 'archived'
                  ? 'Archived is terminal — this campaign can no longer be activated.'
                  : `From ${campaign.status} you can go to ${next.join(' or ')}. Archived is terminal.`}{' '}
                Allowed transitions: draft→active/archived; active→paused/archived; paused→active/archived.
              </p>
            </section>

            <section className={ui.card} aria-labelledby="cmp-avail">
              <div className={ui.cardHead}>
                <h2 className={ui.cardTitle} id="cmp-avail">
                  Availability
                </h2>
                <span className={ui.cardNote}>{win.state}</span>
              </div>
              <dl className={ui.kv}>
                <dt>Payout</dt>
                <dd>
                  <b>{payoutLabel(campaign)}</b>
                </dd>
                <dt>Caps</dt>
                <dd>{capsLabel(campaign)}</dd>
                <dt>Regions</dt>
                <dd>
                  {campaign.allowed_regions.length ? (
                    <span className={ui.chips}>
                      {campaign.allowed_regions.map((code) => (
                        <span key={code} className={ui.chip}>
                          {code}
                        </span>
                      ))}
                    </span>
                  ) : (
                    'All regions'
                  )}
                </dd>
                <dt>Window</dt>
                <dd>
                  {date(campaign.starts_at) ?? 'Now'} → {date(campaign.ends_at) ?? 'open-ended'}
                </dd>
              </dl>
              {campaign.availability_notes ? <p className={ui.note}>{campaign.availability_notes}</p> : null}
            </section>

            <section className={ui.card} aria-labelledby="cmp-linked">
              <h2 className={ui.cardTitle} id="cmp-linked">
                Linked to this campaign
              </h2>
              <ul className={styles.linked}>
                <li className={styles.linkedRow}>
                  <span>Assigned affiliates</span>
                  <b>
                    {count(linked?.activeAssignments)}
                    {linked?.assignments != null && linked.assignments !== linked.activeAssignments ? (
                      <span className={ui.sub}> / {linked.assignments}</span>
                    ) : null}
                  </b>
                  <Link className={ui.cardLink} href={`/assignments?campaign_id=${campaign.id}`}>
                    Assignments →
                  </Link>
                </li>
                <li className={styles.linkedRow}>
                  <span>Parameter profiles</span>
                  <b>{count(linked?.profiles)}</b>
                  <Link className={ui.cardLink} href={`/campaign-parameters?campaign_id=${campaign.id}`}>
                    Parameters →
                  </Link>
                </li>
                <li className={styles.linkedRow}>
                  <span>Landing pages</span>
                  <b>{count(linked?.landingPages)}</b>
                  <Link className={ui.cardLink} href="/landing-pages">
                    Landing pages →
                  </Link>
                </li>
              </ul>
              {campaign.status !== 'archived' && missing.length ? (
                <p className={styles.notReady}>
                  <b>Not ready for traffic.</b> {missing.join(', ')}.
                </p>
              ) : null}
            </section>
          </div>
        </div>
        {activity ? (
          <section className={ui.card} aria-labelledby="cmp-activity">
            <div className={ui.cardHead}>
              <h2 className={ui.cardTitle} id="cmp-activity">
                Recent activity
              </h2>
              <span className={ui.cardNote}>from audit log · {timezone}</span>
            </div>
            <ActivityLogTable entries={activity} timeZone={timezone} caption="Recent activity" />
          </section>
        ) : null}
      </div>
    </ClearAdminShell>
  );
}
