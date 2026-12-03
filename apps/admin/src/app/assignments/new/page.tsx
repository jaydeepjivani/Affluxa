import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { listAssignments } from '@/lib/affiliate-campaigns/assignment-service';
import { loadAssignmentRefs, type CampaignsResult } from '@/lib/affiliate-campaigns/assignment-refs';
import type { AffiliateRef } from '@/lib/affiliate-campaigns/assignment-view';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { AssignmentForm, type ExistingAssignment } from '@/components/assignment-form';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import ui from '../../clear-ui.module.css';
import { upsertAssignmentAction } from '../actions';

type Params = { error?: string; affiliate_id?: string; campaign_id?: string };
type SearchParams = Promise<Params>;

export default async function NewAssignmentPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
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

  const params = await searchParams;
  const [refs, existing, locale] = await Promise.all([
    loadAssignmentRefs(),
    // Only used to warn about / prefill an already-assigned pair.
    listAssignments().catch(() => null),
    loadAdminLocale(),
  ]);

  return (
    <NewAssignmentScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      params={params}
      affiliates={refs.affiliates}
      campaigns={refs.campaigns}
      assignments={(existing && existing.ok ? existing.value : []).map((row) => ({
        // Only what the form uses: duplicate detection + prefill of an existing pair.
        id: row.id,
        affiliate_id: row.affiliate_id,
        campaign_id: row.campaign_id,
        status: row.status,
        payout_amount: row.payout_amount,
        payout_currency: row.payout_currency,
        payout_model: row.payout_model,
        permissions: row.permissions,
        notes: row.notes,
      }))}
    />
  );
}

export function NewAssignmentScreen({
  user,
  brand,
  params,
  affiliates,
  campaigns,
  assignments,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  params: Params;
  affiliates: AffiliateRef[];
  campaigns: CampaignsResult;
  assignments: ExistingAssignment[];
}) {
  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/assignments"
      user={user}
      crumbs={[{ label: 'Partners' }, { label: 'Assignments', href: '/assignments' }, { label: 'New' }]}
    >
      <div className={ui.page}>
        <Link href="/assignments" className={ui.back}>
          ← Back
        </Link>
        <header className={ui.headerText}>
          <h1 className={ui.title}>Assign campaign</h1>
          <p className={ui.lede}>Link an affiliate to a campaign. Changes are audited.</p>
        </header>
        {params.error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Could not save assignment</b>
            <span>{params.error}</span>
          </div>
        ) : null}
        {!campaigns.ok ? (
          <div className={ui.errorBox} role="alert">
            <b>Campaigns unavailable</b>
            <p>{campaigns.error}</p>
          </div>
        ) : affiliates.length === 0 || campaigns.value.length === 0 ? (
          <div className={ui.empty}>
            <b>Need affiliates and campaigns</b>
            <p>Create at least one affiliate company and one campaign first.</p>
            <div className={ui.headerActions}>
              <Link href="/affiliates/new" className={ui.btn}>
                New affiliate
              </Link>
              <Link href="/campaigns/new" className={ui.btn}>
                New campaign
              </Link>
            </div>
          </div>
        ) : (
          <AssignmentForm
            action={upsertAssignmentAction}
            affiliates={affiliates}
            campaigns={campaigns.value}
            assignments={assignments}
            initialAffiliateId={params.affiliate_id}
            initialCampaignId={params.campaign_id}
          />
        )}
      </div>
    </ClearAdminShell>
  );
}
