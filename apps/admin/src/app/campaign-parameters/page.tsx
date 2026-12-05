import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import {
  CANONICAL_TRACKING_PARAMS,
  PARAMETER_PROFILE_STATUSES,
  RESERVED_INTERNAL_KEYS,
  type ParameterMappingRecord,
  type ParameterProfileRecord,
} from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listMappings, listProfiles } from '@/lib/campaign-parameters/parameter-service';
import { isCanonicalKey } from '@/lib/campaign-parameters/parameter-view';
import { listCampaignsForActor } from '@/lib/campaigns/campaign-service';
import { loadMissingCampaignRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import type { CampaignRef } from '@/lib/affiliate-campaigns/assignment-view';
import { listLandingPages } from '@/lib/landing-pages/landing-page-service';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { matchesQuery, paginateRows, tableHrefFactory } from '@/lib/table-query';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { ClearStatusPill } from '@/components/clear-status-pill';
import { ParameterMappingForm } from '@/components/parameter-mapping-form';
import { ParameterUrlPreview } from '@/components/parameter-url-preview';
import ui from '../clear-ui.module.css';
import styles from './campaign-parameters.module.css';
import { createMappingAction } from './actions';

type Params = {
  campaign_id?: string;
  profile_id?: string;
  q?: string;
  status?: string;
  page?: string;
  pageSize?: string;
  error?: string;
  saved?: string;
};

type SearchParams = Promise<Params>;
type ProfilesResult = Awaited<ReturnType<typeof listProfiles>>;
type MappingsResult = Awaited<ReturnType<typeof listMappings>>;
type LandingPageRef = { id: string; label: string; destination_url: string };

const PAGE_SIZES = [10, 25, 50, 100];

export default async function CampaignParametersPage({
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
  const [profiles, mappings, campaignList, locale] = await Promise.all([
    listProfiles(params.campaign_id),
    params.profile_id ? listMappings(params.profile_id) : Promise.resolve(null),
    listCampaignsForActor({ pageSize: '100' }).catch(() => null),
    loadAdminLocale(),
  ]);
  const known: CampaignRef[] =
    campaignList && campaignList.ok
      ? campaignList.value.items.map(({ id, name, status, payout_amount, payout_currency, payout_model }) => ({
          id,
          name,
          status,
          payout_amount,
          payout_currency,
          payout_model,
        }))
      : [];
  const campaigns = await loadMissingCampaignRefs(known, profiles.ok ? profiles.value.map((row) => row.campaign_id) : []);
  const selected = profiles.ok ? profiles.value.find((row) => row.id === params.profile_id) ?? null : null;
  let landingPages: LandingPageRef[] = [];
  if (selected) {
    try {
      const pages = await listLandingPages({ campaign_id: selected.campaign_id });
      landingPages = pages.ok ? pages.value.map((page) => ({ id: page.id, label: page.label, destination_url: page.destination_url })) : [];
    } catch {
      landingPages = [];
    }
  }

  return (
    <CampaignParametersScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      params={params}
      profiles={profiles}
      mappings={mappings}
      campaigns={campaigns}
      landingPages={landingPages}
    />
  );
}

export function CampaignParametersScreen({
  user,
  brand,
  params,
  profiles,
  mappings,
  campaigns,
  landingPages,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  params: Params;
  profiles: ProfilesResult;
  mappings: MappingsResult | null;
  campaigns: Array<{ id: string; name: string }>;
  landingPages: LandingPageRef[];
}) {
  const campaignName = new Map(campaigns.map((campaign) => [campaign.id, campaign.name]));
  const nameOf = (id: string) => campaignName.get(id) ?? `${id.slice(0, 8)}…`;
  const searchable = (row: ParameterProfileRecord) =>
    ({ ...row, campaign_name: campaignName.get(row.campaign_id) }) as unknown as Record<string, unknown>;
  // Search keys as before (name, status, description, campaign_id) plus the campaign name.
  const keys = ['name', 'status', 'description', 'campaign_id', 'campaign_name'];
  const matching = profiles.ok ? profiles.value.filter((row) => matchesQuery(searchable(row), params.q, keys)) : [];
  const filtered = matching.filter((row) => !params.status || row.status === params.status);
  const page = profiles.ok ? paginateRows(filtered, { page: params.page, pageSize: params.pageSize }) : null;
  const query = {
    q: params.q,
    status: params.status,
    campaign_id: params.campaign_id,
    profile_id: params.profile_id,
    pageSize: params.pageSize,
  };
  const counts: Record<string, number> = { '': matching.length };
  for (const status of PARAMETER_PROFILE_STATUSES) counts[status] = matching.filter((row) => row.status === status).length;
  const selected = profiles.ok ? profiles.value.find((row) => row.id === params.profile_id) ?? null : null;
  const hasFilters = Boolean(params.q?.trim() || params.status || params.campaign_id);
  const campaignOptions =
    params.campaign_id && !campaignName.has(params.campaign_id)
      ? [{ id: params.campaign_id, name: `${params.campaign_id.slice(0, 8)}…` }, ...campaigns]
      : campaigns;
  const pageSize = page?.pageSize ?? 25;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);
  const landingLabel = new Map(landingPages.map((lp) => [lp.id, lp.label]));
  const sortedMappings: ParameterMappingRecord[] = mappings?.ok ? [...mappings.value].sort((a, b) => a.sort_order - b.sort_order) : [];
  const banner = params.error
    ? { ok: false, title: 'Action failed', text: params.error }
    : params.saved
      ? { ok: true, title: 'Saved.', text: 'The change was written to the audit log.' }
      : null;
  const crumbs = selected
    ? [{ label: 'Campaigns', href: '/campaigns' }, { label: 'Campaign parameters', href: buildTableHref('/campaign-parameters', { ...query, profile_id: undefined }) }, { label: selected.name }]
    : [{ label: 'Campaigns', href: '/campaigns' }, { label: 'Campaign parameters' }];

  return (
    <ClearAdminShell brand={brand} activeHref="/campaign-parameters" user={user} crumbs={crumbs}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Campaign parameters</h1>
            <p className={ui.lede}>Define tracking parameter and macro mapping profiles. Reserved/internal keys are blocked.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/campaigns" className={ui.btn}>
              Campaigns
            </Link>
            <Link href={params.campaign_id ? `/campaign-parameters/new?campaign_id=${params.campaign_id}` : '/campaign-parameters/new'} className={ui.btnPrimary}>
              + Add new profile
            </Link>
          </div>
        </header>

        {banner ? (
          <div className={`${ui.banner} ${banner.ok ? ui.bannerOk : ui.bannerBad}`} role={banner.ok ? 'status' : 'alert'}>
            <b>{banner.title}</b>
            <span>{banner.text}</span>
            <Link href={buildTableHref('/campaign-parameters', { ...query, page: params.page })} className={ui.dismiss}>
              Dismiss
            </Link>
          </div>
        ) : null}

        <section className={`${ui.card} ${styles.keys}`} aria-label="Tracking keys">
          <div className={styles.keyGroup}>
            <span className={ui.eyebrow}>Canonical tracking keys</span>
            <span className={ui.chips}>
              {CANONICAL_TRACKING_PARAMS.map((key) => (
                <span key={key} className={`${ui.chip} ${ui.chipAcc}`}>
                  {key}
                </span>
              ))}
            </span>
          </div>
          <div className={styles.keyGroup}>
            <span className={ui.eyebrow}>Blocked · never mapped or expanded in macros</span>
            <span className={ui.chips}>
              {RESERVED_INTERNAL_KEYS.map((key) => (
                <span key={key} className={`${ui.chip} ${ui.chipBad}`}>
                  {key.endsWith('_') ? `${key}*` : key}
                </span>
              ))}
            </span>
          </div>
        </section>

        <div className={styles.layout}>
          <section className={ui.card} aria-labelledby="prof-list">
            <div className={ui.cardHead}>
              <h2 className={ui.cardTitle} id="prof-list">
                Profiles
              </h2>
              {profiles.ok ? <span className={ui.cardNote}>{filtered.length} shown</span> : null}
            </div>
            <form method="get" role="search" className={styles.profileFilters}>
              {params.status && (PARAMETER_PROFILE_STATUSES as readonly string[]).includes(params.status) ? (
                <input type="hidden" name="status" value={params.status} />
              ) : null}
              {params.profile_id ? <input type="hidden" name="profile_id" value={params.profile_id} /> : null}
              <label className={styles.selectBox}>
                <span>Search</span>
                <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Name, description, campaign" />
              </label>
              <label className={styles.selectBox}>
                <span>Campaign</span>
                <SearchSelect name="campaign_id" defaultValue={params.campaign_id ?? ''}>
                  <option value="">All campaigns</option>
                  {campaignOptions.map((campaign) => (
                    <option key={campaign.id} value={campaign.id}>
                      {campaign.name}
                    </option>
                  ))}
                </SearchSelect>
              </label>
              <label>
                <span className="afx-visually-hidden">Rows per page</span>
                <SearchSelect name="pageSize" defaultValue={String(pageSize)} className={ui.pageSize}>
                  {pageSizes.map((size) => (
                    <option key={size} value={size}>
                      {size} / page
                    </option>
                  ))}
                </SearchSelect>
              </label>
              <button type="submit" className={ui.btn}>
                Apply
              </button>
            </form>
            <nav className={ui.tabs} aria-label="Filter by status">
              {[{ value: '', label: 'All' }, ...PARAMETER_PROFILE_STATUSES.map((s) => ({ value: s, label: s.charAt(0).toUpperCase() + s.slice(1) }))].map((tab) => (
                <Link
                  key={tab.value || 'all'}
                  className={ui.tab}
                  href={buildTableHref('/campaign-parameters', { ...query, page: undefined }, { status: tab.value || undefined })}
                  aria-current={(params.status ?? '') === tab.value ? 'page' : undefined}
                >
                  {tab.label}
                  {profiles.ok ? <span className={ui.tabCount}>{counts[tab.value] ?? 0}</span> : null}
                </Link>
              ))}
            </nav>

            {!profiles.ok ? (
              <div className={ui.errorBox} role="alert">
                <b>Unable to load profiles</b>
                <p>{profiles.error}</p>
              </div>
            ) : !page || page.items.length === 0 ? (
              hasFilters ? (
                <div className={ui.empty}>
                  <b>No profiles match</b>
                  <Link href="/campaign-parameters" className={ui.btn}>
                    Clear filters
                  </Link>
                </div>
              ) : (
                <div className={ui.empty}>
                  <b>No profiles yet</b>
                  <p>A profile maps click values onto the parameters a campaign&apos;s landing pages expect.</p>
                  <Link href="/campaign-parameters/new" className={ui.btnPrimary}>
                    + Add new profile
                  </Link>
                </div>
              )
            ) : (
              <>
                <ul className={styles.profileList} aria-label="Parameter profiles">
                  {page.items.map((row) => (
                    <li key={row.id} className={styles.profileItem}>
                      <Link
                        className={styles.profileItem}
                        href={buildTableHref('/campaign-parameters', query, { profile_id: row.id, page: String(page.page) })}
                        aria-current={row.id === params.profile_id ? 'true' : undefined}
                        aria-label={`Mappings for ${row.name}`}
                      >
                        <b>{row.name}</b>
                        <ClearStatusPill status={row.status} />
                        <span className={`${ui.sub} ${ui.ellipsis}`}>{nameOf(row.campaign_id)}</span>
                        <DeleteRecordButton resource="parameter-profiles" id={row.id} name={row.name} kind="parameter profile" />
                      </Link>
                    </li>
                  ))}
                </ul>
                <div className={ui.pagination}>
                  <PaginationBar
                    page={page.page}
                    totalPages={page.totalPages}
                    total={page.total}
                    pageSize={page.pageSize}
                    hrefForPage={tableHrefFactory('/campaign-parameters', query)}
                  />
                </div>
              </>
            )}
          </section>

          <div className={ui.col}>
            {!params.profile_id ? (
              <section className={`${ui.card} ${styles.selectPrompt}`}>
                <b>Select a profile</b>
                <p className={ui.note}>Its mappings, an add-mapping form and a URL preview appear here.</p>
              </section>
            ) : (
              <>
                <section className={ui.card} aria-labelledby="map-title">
                  <div className={styles.mapHead}>
                    <div>
                      <span className={ui.eyebrow}>Mappings for profile</span>
                      <h2 className={styles.mapTitle} id="map-title">
                        {selected?.name ?? `${params.profile_id.slice(0, 8)}…`}
                        {selected ? <ClearStatusPill status={selected.status} /> : null}
                      </h2>
                      {selected?.description ? <p className={ui.note}>{selected.description}</p> : null}
                    </div>
                    {selected ? (
                      <Link href={`/campaigns/${selected.campaign_id}`} className={ui.cardLink}>
                        {nameOf(selected.campaign_id)} →
                      </Link>
                    ) : null}
                  </div>
                  {!mappings || !mappings.ok ? (
                    <div className={ui.errorBox} role="alert">
                      <b>Unable to load mappings</b>
                      <p>{mappings?.error ?? 'Unknown error'}</p>
                    </div>
                  ) : sortedMappings.length === 0 ? (
                    <div className={ui.emptySm}>
                      <b>No mappings yet</b>
                      <p>
                        Start with <span className={ui.mono}>click_id</span> — postbacks need it to attribute conversions.
                      </p>
                    </div>
                  ) : (
                    <div className={styles.mapScroll}>
                      <table className={`${ui.table} ${styles.mapTable}`}>
                        <caption className="afx-visually-hidden">Mappings</caption>
                        <thead>
                          <tr>
                            <th scope="col">Order</th>
                            <th scope="col">Source</th>
                            <th scope="col">Destination</th>
                            <th scope="col">Macro</th>
                            <th scope="col">Landing page</th>
                            <th scope="col">Required</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sortedMappings.map((mapping) => (
                            <tr key={mapping.id}>
                              <td className={ui.mono}>{mapping.sort_order}</td>
                              <td>
                                <span className={ui.mono}>{mapping.source_key}</span>
                                {!isCanonicalKey(mapping.source_key) ? <span className={styles.custom}>custom</span> : null}
                              </td>
                              <td className={ui.mono}>{mapping.destination_param}</td>
                              <td className={ui.mono}>{mapping.macro_template ?? '—'}</td>
                              <td>{mapping.landing_page_id ? landingLabel.get(mapping.landing_page_id) ?? `${mapping.landing_page_id.slice(0, 8)}…` : 'All'}</td>
                              <td>{mapping.is_required ? 'Yes' : 'No'}</td>
                              <td>
                                <DeleteRecordButton
                                  resource="parameter-mappings"
                                  id={mapping.id}
                                  name={mapping.destination_param}
                                  kind="parameter mapping"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
                <ParameterMappingForm key={`${params.profile_id}-${sortedMappings.length}`} action={createMappingAction} profileId={params.profile_id} landingPages={landingPages} />
                {mappings?.ok ? <ParameterUrlPreview mappings={sortedMappings} landingPages={landingPages} /> : null}
              </>
            )}
          </div>
        </div>
      </div>
    </ClearAdminShell>
  );
}
