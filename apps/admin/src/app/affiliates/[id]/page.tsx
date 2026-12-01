import Link from 'next/link';
import { redirect } from 'next/navigation';
import { roleHasPermission, type AppRole } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { getAffiliate } from '@/lib/affiliates/affiliate-service';
import { listAssignments } from '@/lib/affiliate-campaigns/assignment-service';
import { listCampaigns } from '@/lib/campaigns/campaign-service';
import {
  formatAffiliateDate,
  loadAdminLocale,
  loadAffiliateActivity,
  type AffiliateActivity,
} from '@/lib/affiliates/affiliate-view';
import { AffiliateForm } from '@/components/affiliate-form';
import { AffiliateStatusActions } from '@/components/affiliate-status-actions';
import { StatusPill } from '@/components/affiliates-table';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import styles from '../../clear-ui.module.css';
import {
  inviteAffiliateAction,
  resetAffiliatePasswordAction,
  setAffiliateStatusAction,
  updateAffiliateAction,
} from '../actions';

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    error?: string;
    saved?: string;
    invited?: string;
    reset?: string;
  }>;
};

function can(role: string, permission: Parameters<typeof roleHasPermission>[1]): boolean {
  try {
    return roleHasPermission(role as AppRole, permission);
  } catch {
    return false;
  }
}

export type AssignmentView = { id: string; campaign: string; payout: string; active: boolean };

function initials(value: string): string {
  const parts = value.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}

/** Campaign assignments for the side panel; null when they can't be loaded. */
async function loadAssignments(affiliateId: string): Promise<AssignmentView[] | null> {
  try {
    const [assignments, campaigns] = await Promise.all([
      listAssignments({ affiliate_id: affiliateId }),
      listCampaigns({ pageSize: '100' }),
    ]);
    if (!assignments.ok) return null;
    const names = new Map(campaigns.ok ? campaigns.value.items.map((campaign) => [campaign.id, campaign.name]) : []);
    return assignments.value.map((assignment) => ({
      id: assignment.id,
      campaign: names.get(assignment.campaign_id) ?? assignment.campaign_id.slice(0, 8),
      payout:
        assignment.payout_amount != null
          ? `${assignment.payout_amount} ${assignment.payout_currency ?? ''}${assignment.payout_model ? ` · ${assignment.payout_model}` : ''}`.trim()
          : 'Campaign default',
      active: assignment.status === 'active',
    }));
  } catch {
    return null;
  }
}

export default async function AffiliateDetailPage({
  params,
  searchParams,
}: PageProps) {
  let profile;
  try {
    profile = await requirePermission('affiliates.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const { id } = await params;
  const query = await searchParams;
  const [result, locale] = await Promise.all([getAffiliate(id), loadAdminLocale()]);
  const [assignments, activity] = result.ok
    ? await Promise.all([
        // Only read other areas' data when the role may see it there too.
        can(profile.role, 'campaigns.manage') ? loadAssignments(result.value.id) : Promise.resolve(null),
        can(profile.role, 'audit.read') ? loadAffiliateActivity(result.value.id, locale.timezone) : Promise.resolve([]),
      ])
    : [null, []];

  return (
    <AffiliateDetailScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role }}
      brand={locale.brand}
      timezone={locale.timezone}
      query={query}
      result={result}
      assignments={assignments}
      activity={activity}
    />
  );
}

export function AffiliateDetailScreen({
  user,
  brand,
  timezone,
  query,
  result,
  assignments,
  activity,
}: {
  user: { name: string; detail?: string };
  brand: string;
  timezone: string;
  query: Awaited<PageProps['searchParams']>;
  result: Awaited<ReturnType<typeof getAffiliate>>;
  assignments: AssignmentView[] | null;
  activity: AffiliateActivity[];
}) {
  const locale = { brand, timezone };
  const baseCrumbs = [{ label: 'Partners' }, { label: 'Affiliates', href: '/affiliates' }];

  if (!result.ok) {
    return (
      <ClearAdminShell brand={locale.brand} activeHref="/affiliates" user={user} crumbs={[...baseCrumbs, { label: 'Affiliate' }]}>
        <div className={styles.page}>
          <Link href="/affiliates" className={styles.back}>
            ← Back to list
          </Link>
          <h1 className={styles.title}>Affiliate</h1>
          <div className={styles.errorBox} role="alert">
            <b>Affiliate unavailable</b>
            <p>{result.error}</p>
          </div>
        </div>
      </ClearAdminShell>
    );
  }

  const affiliate = result.value;
  const users = affiliate.users ?? [];
  const banner = query.error
    ? { tone: 'bad' as const, title: 'Action failed', text: query.error }
    : query.saved
      ? { tone: 'ok' as const, title: 'Changes saved.', text: 'The change was written to the audit log.' }
      : query.invited
        ? { tone: 'ok' as const, title: 'Invitation sent.', text: 'The user receives an email to set up portal access.' }
        : query.reset
          ? { tone: 'ok' as const, title: 'Password reset email requested.', text: 'The user receives a reset link by email.' }
          : null;

  return (
    <ClearAdminShell
      brand={locale.brand}
      activeHref="/affiliates"
      user={user}
      crumbs={[...baseCrumbs, { label: affiliate.name }]}
    >
      <div className={styles.page}>
        <Link href="/affiliates" className={styles.back}>
          ← Back to list
        </Link>
        <header className={styles.header}>
          <div className={styles.headerText}>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>{affiliate.name}</h1>
              <StatusPill status={affiliate.status} large />
            </div>
            <p className={styles.meta}>
              <span>Status: {affiliate.status}</span>
              <span>
                External ID <span className={styles.mono}>{affiliate.external_affiliate_id ?? '—'}</span>
              </span>
              <span>Created {formatAffiliateDate(affiliate.created_at, locale.timezone)}</span>
              <span className={styles.mono}>{affiliate.id.slice(0, 8)}</span>
            </p>
          </div>
          <div className={styles.headerActions}>
            <DeleteRecordButton resource="affiliates" id={affiliate.id} name={affiliate.name} kind="partner" redirectTo="/affiliates" />
          </div>
        </header>

        {banner ? (
          <div className={`${styles.banner} ${banner.tone === 'ok' ? styles.bannerOk : styles.bannerBad}`} role={banner.tone === 'ok' ? 'status' : 'alert'}>
            <b>{banner.title}</b>
            <span>{banner.text}</span>
            <Link href={`/affiliates/${affiliate.id}`} className={styles.dismiss}>
              Dismiss
            </Link>
          </div>
        ) : null}

        <div className={styles.split}>
          <div className={styles.col}>
            <AffiliateForm
              key={`${affiliate.updated_at}-${affiliate.status}`}
              action={updateAffiliateAction}
              affiliate={affiliate}
              submitLabel="Save changes"
              footerNote={`Last change ${formatAffiliateDate(affiliate.updated_at, locale.timezone)}`}
            />

            <section className={styles.card} aria-labelledby="aff-activity-title">
              <div className={styles.cardHead}>
                <h2 className={styles.cardTitle} id="aff-activity-title">
                  Recent activity
                </h2>
                <span className={styles.cardNote}>from audit log · {locale.timezone}</span>
              </div>
              {activity.length ? (
                <ul className={styles.list}>
                  {activity.map((entry: AffiliateActivity) => (
                    <li key={entry.id} className={styles.activityRow}>
                      <span className={styles.muted}>{entry.when}</span>
                      <span className={styles.activityAction}>{entry.action}</span>
                      <span className={styles.ellipsis}>{entry.detail}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.note}>No recorded changes yet.</p>
              )}
            </section>
          </div>

          <div className={styles.col}>
            <section className={styles.card} aria-labelledby="aff-status-title">
              <h2 className={styles.cardTitle} id="aff-status-title">
                Quick status
              </h2>
              <AffiliateStatusActions
                key={affiliate.status}
                action={setAffiliateStatusAction}
                affiliateId={affiliate.id}
                affiliateName={affiliate.name}
                current={affiliate.status}
              />
              <p className={styles.note}>
                Suspend/deactivate marks linked affiliate user profiles inactive. Activating the company does not automatically
                re-enable users.
              </p>
            </section>

            <section className={styles.card} aria-labelledby="aff-asg-title">
              <div className={styles.cardHead}>
                <h2 className={styles.cardTitle} id="aff-asg-title">
                  Campaign assignments
                </h2>
                <Link href="/assignments/new" className={styles.cardLink}>
                  + Assign campaign
                </Link>
              </div>
              {assignments === null ? (
                <p className={styles.note}>Assignments could not be loaded.</p>
              ) : assignments.length === 0 ? (
                <p className={styles.note}>No campaigns assigned. Assign one to enable links.</p>
              ) : (
                <>
                  <ul className={styles.list}>
                    {assignments.map((assignment) => (
                      <li key={assignment.id} className={styles.listRow}>
                        <b className={styles.ellipsis}>{assignment.campaign}</b>
                        <span className={styles.sub}>{assignment.payout}</span>
                        <span className={`${styles.pill} ${assignment.active ? styles['tone-active'] : styles['tone-inactive']}`}>
                          {assignment.active ? 'Active' : 'Inactive'}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <Link href={`/assignments?affiliate_id=${affiliate.id}`} className={styles.cardLink}>
                    View in Assignments →
                  </Link>
                </>
              )}
            </section>

            <section className={styles.card} aria-labelledby="aff-users-title">
              <div className={styles.cardHead}>
                <h2 className={styles.cardTitle} id="aff-users-title">
                  Portal users
                </h2>
                <span className={styles.cardNote}>
                  {users.length} {users.length === 1 ? 'user' : 'users'} · {users.filter((u) => u.is_active).length} active
                </span>
              </div>
              {users.length === 0 ? (
                <div className={styles.emptySm}>
                  <b>No users yet</b>
                  <p>Invite an affiliate user to access the portal.</p>
                </div>
              ) : (
                <ul className={styles.list} aria-label="Affiliate users">
                  {users.map((portalUser) => (
                    <li key={portalUser.id} className={styles.userRow}>
                      <span className={styles.avatar} aria-hidden="true">
                        {initials(portalUser.display_name || portalUser.email || '?')}
                      </span>
                      <span className={styles.userText}>
                        <b>{portalUser.email ?? '—'}</b>
                        <span className={styles.userMeta}>
                          {portalUser.display_name ?? '—'}
                          <span className={`${styles.pill} ${portalUser.is_active ? styles['tone-active'] : styles['tone-inactive']}`}>
                            {portalUser.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </span>
                      </span>
                      <DeleteRecordButton
                        resource="affiliate-users"
                        id={portalUser.id}
                        name={portalUser.email ?? portalUser.display_name ?? 'user'}
                        kind="partner user"
                      />
                      <form action={resetAffiliatePasswordAction}>
                        <input type="hidden" name="id" value={affiliate.id} />
                        <input type="hidden" name="user_id" value={portalUser.id} />
                        <button type="submit" className={`${styles.btn} ${styles.btnSm}`}>
                          Send password reset
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={styles.card} aria-labelledby="aff-invite-title">
              <h2 className={styles.cardTitle} id="aff-invite-title">
                Invite user
              </h2>
              <form action={inviteAffiliateAction} className={styles.inviteForm}>
                <input type="hidden" name="id" value={affiliate.id} />
                <label className={styles.field} htmlFor="aff-invite-email">
                  Email *
                  <input id="aff-invite-email" className={styles.input} name="email" type="email" required placeholder="name@company.com" />
                </label>
                <label className={styles.field} htmlFor="aff-invite-name">
                  Display name
                  <input id="aff-invite-name" className={styles.input} name="display_name" placeholder="Optional" />
                </label>
                <button type="submit" className={styles.btnInk}>
                  Send invitation
                </button>
              </form>
              <p className={styles.note}>
                Invitations require the server-only service role key and Supabase Auth email delivery. Invited users get the{' '}
                <span className={styles.mono}>affiliate</span> role.
              </p>
            </section>
          </div>
        </div>
      </div>
    </ClearAdminShell>
  );
}
