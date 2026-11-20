import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isAssignableLandingPage } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { loadAssignmentRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { listAssignments } from '@/lib/affiliate-campaigns/assignment-service';
import { listLandingPages } from '@/lib/landing-pages/landing-page-service';
import { listTrackingLinks } from '@/lib/tracking/tracking-link-service';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { linkTags } from '@/lib/tracking/tracking-link-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import {
  TrackingLinkForm,
  type PairAssignment,
  type PairLink,
  type QuickLandingPage,
} from '@/components/tracking-link-form';
import { createTrackingLinkAction } from '../actions';
import ui from '../../clear-ui.module.css';

type Params = { error?: string; saved?: string; click_id?: string };
type SearchParams = Promise<Params>;
type Ref = { id: string; name: string; status?: string };

export default async function NewTrackingLinkPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  let profile;
  try {
    profile = await requirePermission('leads.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const [refs, assignments, pages, links, locale] = await Promise.all([
    loadAssignmentRefs().catch(() => null),
    listAssignments().catch(() => null),
    listLandingPages().catch(() => null),
    listTrackingLinks().catch(() => null),
    loadAdminLocale(),
  ]);

  return (
    <NewTrackingLinkScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role }}
      brand={locale.brand}
      params={params}
      affiliates={refs ? refs.affiliates : []}
      campaigns={refs && refs.campaigns.ok ? refs.campaigns.value.map(({ id, name, status }) => ({ id, name, status })) : []}
      campaignsTruncated={Boolean(refs && refs.campaigns.ok && refs.campaigns.total > refs.campaigns.value.length)}
      assignments={
        assignments && assignments.ok
          ? assignments.value.map(({ affiliate_id, campaign_id, status }) => ({ affiliate_id, campaign_id, status }))
          : null
      }
      landingPages={
        pages && pages.ok
          ? pages.value
              .filter(isAssignableLandingPage)
              .map(({ id, campaign_id, label, destination_url }) => ({ id, campaign_id, label, destination_url }))
          : []
      }
      links={
        links && links.ok
          ? links.value.map((link) => ({
              id: link.id,
              click_id: link.click_id,
              affiliate_id: link.affiliate_id,
              campaign_id: link.campaign_id,
              url: link.generated_url,
              created: formatAffiliateDateTime(link.created_at, locale.timezone),
              tags: linkTags(link.params),
            }))
          : []
      }
      action={createTrackingLinkAction}
    />
  );
}

export function NewTrackingLinkScreen({
  user,
  brand,
  params,
  affiliates,
  campaigns,
  campaignsTruncated = false,
  assignments = null,
  landingPages = [],
  links = [],
  action,
}: {
  user: { name: string; detail?: string };
  brand: string;
  params: Params;
  affiliates: Ref[];
  campaigns: Ref[];
  campaignsTruncated?: boolean;
  assignments?: PairAssignment[] | null;
  landingPages?: QuickLandingPage[];
  links?: PairLink[];
  action: (formData: FormData) => Promise<void>;
}) {
  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/tracking-links"
      user={user}
      crumbs={[{ label: 'Traffic' }, { label: 'Tracking Links', href: '/tracking-links' }, { label: 'Create tracking link' }]}
    >
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Create tracking link</h1>
            <p className={ui.lede}>Generate a campaign/affiliate link with locked attribution and a click ID.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/tracking-links" className={ui.btn}>
              Back to tracking links
            </Link>
          </div>
        </header>
        {params.error ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Could not generate link</b>
            <span>{params.error}</span>
          </div>
        ) : null}
        {params.saved ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            Link generated{params.click_id ? ` (${params.click_id})` : ''}.
          </p>
        ) : null}
        <TrackingLinkForm
          action={action}
          affiliates={affiliates}
          campaigns={campaigns}
          campaignsTruncated={campaignsTruncated}
          assignments={assignments}
          landingPages={landingPages}
          links={links}
        />
      </div>
    </ClearAdminShell>
  );
}
