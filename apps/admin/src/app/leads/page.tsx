import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import { LEAD_STATUSES } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listLeads } from '@/lib/leads/lead-service';
import { LEAD_STATUS_TONE, leadPayoutLabel, regionLabel, trackingEntries } from '@/lib/leads/lead-view';
import { loadAssignmentRefs } from '@/lib/affiliate-campaigns/assignment-refs';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { tableHrefFactory } from '@/lib/table-query';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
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

  return (
    <LeadsListScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      params={params}
      result={result}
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
  campaigns,
  affiliates,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  params: Params;
  result: ListResult;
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
  const campaignName = new Map(campaigns.map((c) => [c.id, c.name]));
  const affiliateName = new Map(affiliates.map((a) => [a.id, a.name]));
  const withCurrent = (list: Ref[], id?: string) => (id && !list.some((item) => item.id === id) ? [{ id, name: `${id.slice(0, 8)}…` }, ...list] : list);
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
              <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="External ID, click, region" />
            </label>
            <label className={styles.box}>
              <span>Country</span>
              <input name="country" className={styles.short} defaultValue={params.country ?? ''} placeholder="US" />
            </label>
            <label className={styles.box}>
              <span>Click ID</span>
              <input name="click_id" className={styles.mid} defaultValue={params.click_id ?? ''} placeholder="ck_…" />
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
              <div className={ui.tableWrap}>
                <table className={ui.table}>
                  <caption className="afx-visually-hidden">Synchronized leads</caption>
                  <colgroup>
                    <col style={{ width: '15%' }} />
                    <col className={ui.colContact} style={{ width: '18%' }} />
                    <col style={{ width: '104px' }} />
                    <col style={{ width: '11%' }} />
                    <col style={{ width: '10%' }} />
                    <col className={ui.colCreated} style={{ width: '19%' }} />
                    <col style={{ width: '14%' }} />
                    <col style={{ width: '64px' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col">External ID</th>
                      <th scope="col" className={ui.colContact}>
                        Campaign · affiliate
                      </th>
                      <th scope="col">Status</th>
                      <th scope="col">Region</th>
                      <th scope="col">Payout</th>
                      <th scope="col" className={ui.colCreated}>
                        Tracking
                      </th>
                      <th scope="col">Occurred</th>
                      <th scope="col">
                        <span className="afx-visually-hidden">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.value.items.map((lead) => {
                      const track = trackingEntries(lead.tracking);
                      return (
                        <tr key={lead.id}>
                          <td>
                            <span className={styles.cellStack}>
                              <Link href={`/leads/${lead.id}`} className={`${styles.extLink} ${ui.ellipsis}`}>
                                {lead.external_lead_id}
                              </Link>
                              <span className={`${ui.sub} ${ui.mono} ${ui.ellipsis}`}>{lead.integration_id.slice(0, 8)}</span>
                            </span>
                          </td>
                          <td className={ui.colContact}>
                            <span className={styles.cellStack}>
                              <span className={ui.ellipsis}>
                                {(lead.campaign_id && campaignName.get(lead.campaign_id)) ?? lead.campaign_external_id ?? '—'}
                              </span>
                              <span className={`${ui.sub} ${ui.ellipsis}`}>
                                {(lead.affiliate_id && affiliateName.get(lead.affiliate_id)) ?? lead.affiliate_external_id ?? '—'}
                              </span>
                            </span>
                          </td>
                          <td>
                            <span className={`${ui.pill} ${ui[LEAD_STATUS_TONE[lead.status] ?? 'tone-archived']}`}>{cap(lead.status)}</span>
                          </td>
                          <td>
                            <span className={ui.ellipsis}>{regionLabel(lead)}</span>
                          </td>
                          <td>
                            <b>{leadPayoutLabel(lead)}</b>
                          </td>
                          <td className={ui.colCreated}>
                            {track.length ? (
                              <span className={styles.track}>
                                {track.slice(0, 2).map((entry) => (
                                  <span key={entry.key} className={ui.chip} title={`${entry.label}=${entry.value}`}>
                                    <span className={styles.trackKey}>{entry.label}=</span>
                                    {entry.value.length > 12 ? `${entry.value.slice(0, 12)}…` : entry.value}
                                  </span>
                                ))}
                                {track.length > 2 ? <span className={ui.chip}>+{track.length - 2}</span> : null}
                              </span>
                            ) : (
                              <span className={ui.muted}>—</span>
                            )}
                          </td>
                          <td className={ui.sub}>{formatAffiliateDateTime(lead.source_occurred_at ?? lead.created_at, timezone)}</td>
                          <td className={ui.num}>
                            <span className={ui.actionCluster}>
                              <DeleteRecordButton resource="leads" id={lead.id} name={lead.external_lead_id} kind="lead" />
                              <Link className={ui.openLink} href={`/leads/${lead.id}`} aria-label={`Open lead ${lead.external_lead_id}`}>
                                Open →
                              </Link>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <ul className={ui.cards} aria-label="Synchronized leads">
                {result.value.items.map((lead) => (
                  <li key={lead.id} className={ui.mCard}>
                    <Link href={`/leads/${lead.id}`}>
                      <span className={ui.mCardTop}>
                        <b className={ui.mono}>{lead.external_lead_id}</b>
                        <span className={`${ui.pill} ${ui[LEAD_STATUS_TONE[lead.status] ?? 'tone-archived']}`}>{cap(lead.status)}</span>
                      </span>
                      <span className={ui.sub}>
                        {regionLabel(lead)} · {leadPayoutLabel(lead)}
                      </span>
                      <span className={ui.sub}>{formatAffiliateDateTime(lead.source_occurred_at ?? lead.created_at, timezone)}</span>
                    </Link>
                    <DeleteRecordButton resource="leads" id={lead.id} name={lead.external_lead_id} kind="lead" />
                  </li>
                ))}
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
