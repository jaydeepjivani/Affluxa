import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import { LEAD_STATUSES } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { loadAssignmentRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { loadClickAttributions, overlayStoredAttribution, type ClickAttribution } from '@/lib/leads/lead-attribution';
import { loadRecordNames } from '@/lib/analytics/record-names';
import { listLeads } from '@/lib/leads/lead-service';
import { LEAD_STATUS_TONE, leadPayoutLabel, trackingEntries } from '@/lib/leads/lead-view';
import { tableHrefFactory } from '@/lib/table-query';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { CopyIcon, CopyId, IdentityLines, IdOrDash, TrackingStack, attributionFor } from './lead-identity';
import { LeadCard, LeadTableRow } from './lead-row';
import ui from '../clear-ui.module.css';
import styles from './leads.module.css';

type Params = {
  q?: string;
  status?: string;
  region?: string;
  country?: string;
  click_id?: string;
  external_lead_id?: string;
  campaign_id?: string;
  affiliate_id?: string;
  page?: string;
  pageSize?: string;
};

type SearchParams = Promise<Params>;
type ListResult = Awaited<ReturnType<typeof listLeads>>;
type Ref = { id: string; name: string };

const PAGE_SIZES = [10, 25, 50, 100];
const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  let profile;
  try {
    profile = await requirePermission('leads.read');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const [result, refs, locale] = await Promise.all([
    listLeads({
      q: params.q,
      status: params.status as never,
      region: params.region,
      country: params.country,
      click_id: params.click_id,
      external_lead_id: params.external_lead_id,
      // The service has always supported these two filters; the page now exposes them.
      campaign_id: params.campaign_id,
      affiliate_id: params.affiliate_id,
      page: params.page,
      pageSize: params.pageSize,
    }),
    loadAssignmentRefs().catch(() => null),
    loadAdminLocale(),
  ]);
  const attributions = result.ok
    ? await loadClickAttributions(result.value.items.map((lead) => lead.tracking.click_id))
    : {};
  const storedNames = result.ok
    ? await loadRecordNames(
        result.value.items.map((lead) => lead.affiliate_id ?? ''),
        result.value.items.map((lead) => lead.campaign_id ?? ''),
      )
    : { affiliates: [], campaigns: [] };
  const nameMaps = {
    campaigns: new Map(storedNames.campaigns.map((row) => [row.id, { name: row.name, shortCode: null as string | null }])),
    partners: new Map(storedNames.affiliates.map((row) => [row.id, { name: row.name, shortCode: null as string | null }])),
  };

  return (
    <LeadsListScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      params={params}
      result={result}
      attributions={attributions}
      nameMaps={nameMaps}
      campaigns={refs && refs.campaigns.ok ? refs.campaigns.value.map(({ id, name }) => ({ id, name })) : []}
      affiliates={refs ? refs.affiliates.map(({ id, name }) => ({ id, name })) : []}
    />
  );
}

export function LeadsListScreen({
  user,
  brand,
  timezone,
  params,
  result,
  attributions,
  nameMaps = { campaigns: new Map(), partners: new Map() },
  campaigns,
  affiliates,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  params: Params;
  result: ListResult;
  attributions: Record<string, ClickAttribution>;
  nameMaps?: { campaigns: Map<string, { name: string; shortCode: string | null }>; partners: Map<string, { name: string; shortCode: string | null }> };
  campaigns: Ref[];
  affiliates: Ref[];
}) {
  const query = {
    q: params.q,
    status: params.status,
    region: params.region,
    country: params.country,
    click_id: params.click_id,
    external_lead_id: params.external_lead_id,
    campaign_id: params.campaign_id,
    affiliate_id: params.affiliate_id,
    pageSize: params.pageSize,
  };
  const withCurrent = (list: Ref[], id?: string) => (id && !list.some((item) => item.id === id) ? [{ id, name: id }, ...list] : list);
  const hasFilters = Boolean(
    params.q?.trim() || params.status || params.region || params.country || params.click_id || params.external_lead_id || params.campaign_id || params.affiliate_id,
  );
  const validStatus = (LEAD_STATUSES as readonly string[]).includes(params.status ?? '') ? params.status : undefined;
  const pageSize = result.ok ? result.value.pageSize : 25;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);
  const { status: _omit, ...withoutStatus } = query;
  void _omit;

  return (
    <ClearAdminShell brand={brand} activeHref="/leads" user={user} crumbs={[{ label: 'Traffic' }, { label: 'Leads' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <div className={ui.titleRow}>
              <h1 className={ui.title}>Leads</h1>
              <span className={styles.adminTag}>ADMIN ONLY</span>
            </div>
            <p className={ui.lede}>Admin-only synchronized lead projections from CI4. Affiliates never see row-level lead data.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/postbacks" className={ui.btn}>
              Postbacks
            </Link>
          </div>
        </header>

        <section className={ui.card} aria-label="Synchronized leads">
          <div className={ui.toolbar}>
            <nav className={ui.tabs} aria-label="Filter by status">
              {[{ value: '', label: 'All' }, ...LEAD_STATUSES.map((s) => ({ value: s, label: cap(s) }))].map((tab) => {
                const current = (params.status ?? '') === tab.value;
                return (
                  <Link
                    key={tab.value || 'all'}
                    className={ui.tab}
                    href={buildTableHref('/leads', withoutStatus, { status: tab.value || undefined })}
                    aria-current={current ? 'page' : undefined}
                  >
                    {tab.label}
                    {current && result.ok ? <span className={ui.tabCount}>{result.value.total}</span> : null}
                  </Link>
                );
              })}
            </nav>
            {hasFilters ? (
              <Link href="/leads" className={`${ui.cardLink} ${ui.pushRight}`}>
                Clear filters
              </Link>
            ) : null}
          </div>
          <form method="get" role="search" className={styles.filters}>
            {validStatus ? <input type="hidden" name="status" value={validStatus} /> : null}
            {params.region ? <input type="hidden" name="region" value={params.region} /> : null}
            {params.external_lead_id ? <input type="hidden" name="external_lead_id" value={params.external_lead_id} /> : null}
            <label className={styles.box}>
              <span>Search</span>
              <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="External ID or click" />
            </label>
            <label className={styles.box}>
              <span>Country</span>
              <input name="country" className={styles.short} defaultValue={params.country ?? ''} placeholder="US" />
            </label>
            <label className={styles.box}>
              <span>Click ID</span>
              <input name="click_id" className={styles.mid} defaultValue={params.click_id ?? ''} placeholder="clk_abc" />
            </label>
            <label className={styles.box}>
              <span>Campaign</span>
              <SearchSelect name="campaign_id" defaultValue={params.campaign_id ?? ''}>
                <option value="">All</option>
                {withCurrent(campaigns, params.campaign_id).map((campaign) => (
                  <option key={campaign.id} value={campaign.id}>
                    {campaign.name}
                  </option>
                ))}
              </SearchSelect>
            </label>
            <label className={styles.box}>
              <span>Affiliate</span>
              <SearchSelect name="affiliate_id" defaultValue={params.affiliate_id ?? ''}>
                <option value="">All</option>
                {withCurrent(affiliates, params.affiliate_id).map((affiliate) => (
                  <option key={affiliate.id} value={affiliate.id}>
                    {affiliate.name}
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

          {!result.ok ? (
            <div className={ui.errorBox} role="alert">
              <b>Unable to load leads</b>
              <p>{result.error}</p>
            </div>
          ) : result.value.items.length === 0 ? (
            hasFilters ? (
              <div className={ui.empty}>
                <b>No leads match these filters</b>
                <Link href="/leads" className={ui.btn}>
                  Clear filters
                </Link>
              </div>
            ) : (
              <div className={ui.empty}>
                <b>No synchronized leads</b>
                <p>Leads appear here after CI4 integration events are ingested (M09).</p>
                <Link href="/integrations" className={ui.btn}>
                  Check integrations
                </Link>
              </div>
            )
          ) : (
            <>
              <div className={`${ui.tableWrap} ${styles.scroll}`}>
                <table className={`${ui.table} ${styles.fullTable}`}>
                  <caption className="afx-visually-hidden">Synchronized leads</caption>
                  <thead>
                    <tr>
                      <th scope="col">External ID</th>
                      <th scope="col">Campaign</th>
                      <th scope="col">Partner</th>
                      <th scope="col">CRM C/A</th>
                      <th scope="col">Status</th>
                      <th scope="col">Payout</th>
                      <th scope="col">Tracking</th>
                      <th scope="col">Occurred</th>
                      <th scope="col">
                        <span className="afx-visually-hidden">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.value.items.map((lead) => {
                      const attribution = overlayStoredAttribution(attributionFor(lead.tracking.click_id, attributions), lead, nameMaps);
                      return (
                        <LeadTableRow key={lead.id} href={`/leads/${lead.id}`} label={`Open lead ${lead.external_lead_id}`}>
                          <td>
                            <span className={styles.cellStack}>
                              <span className={styles.idRow}>
                                <Link href={`/leads/${lead.id}`} className={styles.extLink}>{lead.external_lead_id}</Link><CopyIcon value={lead.external_lead_id} label="Copy CRM lead id" />
                              </span>
                              <CopyId value={lead.id} label="Copy Affluxa lead id" />
                            </span>
                          </td>
                          <td>
                            <IdentityLines entity={attribution.campaign} kind="campaign" />
                          </td>
                          <td>
                            <IdentityLines entity={attribution.partner} kind="partner" />
                          </td>
                          <td>
                            <span className={styles.cellStack}>
                              <IdOrDash value={lead.campaign_external_id} label="Copy CRM campaign id" />
                              <IdOrDash value={lead.affiliate_external_id} label="Copy CRM affiliate id" />
                            </span>
                          </td>
                          <td>
                            <span className={`${ui.pill} ${ui[LEAD_STATUS_TONE[lead.status] ?? 'tone-archived']}`}>{cap(lead.status)}</span>
                          </td>
                          <td>
                            <b>{leadPayoutLabel(lead)}</b>
                          </td>
                          <td>
                            <TrackingStack entries={trackingEntries(lead.tracking)} />
                          </td>
                          <td className={ui.sub}>{formatAffiliateDateTime(lead.source_occurred_at ?? lead.created_at, timezone)}</td>
                          <td className={ui.num}>
                            <DeleteRecordButton resource="leads" id={lead.id} name={lead.external_lead_id} kind="lead" />
                          </td>
                        </LeadTableRow>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <ul className={ui.cards} aria-label="Synchronized leads">
                {result.value.items.map((lead) => {
                  const attribution = overlayStoredAttribution(attributionFor(lead.tracking.click_id, attributions), lead, nameMaps);
                  return (
                    <LeadCard key={lead.id} href={`/leads/${lead.id}`} label={`Open lead ${lead.external_lead_id}`} className={ui.mCard}>
                      <span className={ui.mCardTop}>
                        <span className={styles.idRow}>
                          <Link href={`/leads/${lead.id}`} className={styles.extLink}>{lead.external_lead_id}</Link><CopyIcon value={lead.external_lead_id} label="Copy CRM lead id" />
                        </span>
                        <span className={`${ui.pill} ${ui[LEAD_STATUS_TONE[lead.status] ?? 'tone-archived']}`}>{cap(lead.status)}</span>
                      </span>
                      <CopyId value={lead.id} label="Copy Affluxa lead id" />
                      <span className={styles.cardLine}>
                        <span className={styles.cardKey}>Campaign</span>
                        <IdentityLines entity={attribution.campaign} kind="campaign" />
                      </span>
                      <span className={styles.cardLine}>
                        <span className={styles.cardKey}>Partner</span>
                        <IdentityLines entity={attribution.partner} kind="partner" />
                      </span>
                      <span className={styles.cardLine}>
                        <span className={styles.cardKey}>CRM C/A</span>
                        <span className={styles.cellStack}>
                          <IdOrDash value={lead.campaign_external_id} label="Copy CRM campaign id" />
                          <IdOrDash value={lead.affiliate_external_id} label="Copy CRM affiliate id" />
                        </span>
                      </span>
                      <TrackingStack entries={trackingEntries(lead.tracking)} />
                      <span className={ui.sub}>{leadPayoutLabel(lead)}</span>
                      <span className={ui.sub}>{formatAffiliateDateTime(lead.source_occurred_at ?? lead.created_at, timezone)}</span>
                      <DeleteRecordButton resource="leads" id={lead.id} name={lead.external_lead_id} kind="lead" />
                    </LeadCard>
                  );
                })}
              </ul>
              <div className={ui.pagination}>
                <PaginationBar
                  page={result.value.page}
                  totalPages={result.value.totalPages}
                  total={result.value.total}
                  pageSize={result.value.pageSize}
                  hrefForPage={tableHrefFactory('/leads', query)}
                />
              </div>
            </>
          )}
        </section>
        <p className={ui.note}>
          Leads are read-only projections of CI4 events. Affiliates only see aggregates in their portal. Opening a lead writes{' '}
          <span className={ui.mono}>lead.view</span> to the audit log.
        </p>
      </div>
    </ClearAdminShell>
  );
}
