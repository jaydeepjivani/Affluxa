import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import { CAMPAIGN_STATUSES, type CampaignRecord } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listCampaignsForActor } from '@/lib/campaigns/campaign-service';
import { countCampaignsForActor } from '@/lib/campaigns/campaign-counts';
import { campaignHostLabel, capsLabel, payoutLabel, runWindow } from '@/lib/campaigns/campaign-view';
import { formatAffiliateDate, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { tableHrefFactory } from '@/lib/table-query';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { ClearStatusPill } from '@/components/clear-status-pill';
import ui from '../clear-ui.module.css';
import styles from './campaigns.module.css';

type Params = {
  q?: string;
  status?: string;
  page?: string;
  pageSize?: string;
};

type SearchParams = Promise<Params>;

type ListResult = Awaited<ReturnType<typeof listCampaignsForActor>>;

const STATUS_TABS = [{ value: '', label: 'All' }, ...CAMPAIGN_STATUSES.map((status) => ({ value: status, label: status.charAt(0).toUpperCase() + status.slice(1) }))];
const PAGE_SIZES = [10, 25, 50, 100];
const WIN_CLASS = { ok: styles.winOk, warn: styles.winWarn, acc: styles.winAcc, mute: styles.winMute } as const;

export default async function CampaignsPage({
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
  const [result, locale, counts] = await Promise.all([
    listCampaignsForActor({
      q: params.q,
      status: params.status,
      page: params.page,
      pageSize: params.pageSize,
    }),
    loadAdminLocale(),
    // Totals per status (same search) for the tabs and summary cards.
    countCampaignsForActor(params.q),
  ]);

  return (
    <CampaignsListScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      params={params}
      result={result}
      counts={counts}
      now={new Date().toISOString()}
    />
  );
}

export function CampaignsListScreen({
  user,
  brand,
  timezone,
  params,
  result,
  counts,
  now,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  params: Params;
  result: ListResult;
  /** Campaign totals per status for the current search; null if unavailable. */
  counts: Record<string, number> | null;
  /** Reference time for run-window labels (server time, ISO). */
  now: string;
}) {
  const query = {
    q: params.q,
    status: params.status,
    pageSize: params.pageSize,
  };
  const nowDate = new Date(now);
  const total = counts ? Object.values(counts).reduce((sum, n) => sum + n, 0) : null;
  const tabCount = (value: string) => (counts ? (value ? counts[value] ?? 0 : total) : null);
  const validStatus = (CAMPAIGN_STATUSES as readonly string[]).includes(params.status ?? '') ? params.status : undefined;
  const hasFilters = Boolean(params.q?.trim() || params.status);
  const pageSize = result.ok ? result.value.pageSize : 25;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);
  const date = (iso: string | null) => (iso ? formatAffiliateDate(iso, timezone) : null);
  const windowText = (campaign: CampaignRecord) => {
    const starts = date(campaign.starts_at);
    const ends = date(campaign.ends_at);
    if (!starts && !ends) return 'No start or end';
    return `${starts ?? 'Now'} → ${ends ?? 'open-ended'}`;
  };

  return (
    <ClearAdminShell brand={brand} activeHref="/campaigns" user={user} crumbs={[{ label: 'Campaigns' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Campaigns</h1>
            <p className={ui.lede}>Manage campaign lifecycle, payouts, regions and availability caps.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/campaign-parameters" className={ui.btn}>
              Parameters
            </Link>
            <Link href="/campaigns/new" className={ui.btnPrimary}>
              + New campaign
            </Link>
          </div>
        </header>

        {counts ? (
          <div className={ui.kpis}>
            <div className={ui.kpi}>
              <span>Active campaigns</span>
              <b>{counts.active}</b>
              <small>of {total} campaigns</small>
            </div>
            <div className={ui.kpi}>
              <span>Paused</span>
              <b>{counts.paused}</b>
              <small>not serving traffic</small>
            </div>
            <div className={ui.kpi}>
              <span>Draft</span>
              <b>{counts.draft}</b>
              <small>being set up</small>
            </div>
            <div className={ui.kpi}>
              <span>Archived</span>
              <b>{counts.archived}</b>
              <small>terminal</small>
            </div>
          </div>
        ) : null}

        <section className={ui.card} aria-label="Campaigns">
          <div className={ui.toolbar}>
            <nav className={ui.tabs} aria-label="Filter by status">
              {STATUS_TABS.map((tab) => (
                <Link
                  key={tab.value || 'all'}
                  className={ui.tab}
                  href={buildTableHref('/campaigns', { q: params.q, pageSize: params.pageSize }, { status: tab.value || undefined })}
                  aria-current={(params.status ?? '') === tab.value ? 'page' : undefined}
                >
                  {tab.label}
                  {tabCount(tab.value) != null ? <span className={ui.tabCount}>{tabCount(tab.value)}</span> : null}
                </Link>
              ))}
            </nav>
            <form method="get" role="search" className={ui.search}>
              {validStatus ? <input type="hidden" name="status" value={validStatus} /> : null}
              <label className={ui.searchBox}>
                <span>Search</span>
                <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Name, vertical, external ID" />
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
          </div>

          {!result.ok ? (
            <div className={ui.errorBox} role="alert">
              <b>Unable to load campaigns</b>
              <p>{result.error}</p>
            </div>
          ) : result.value.items.length === 0 ? (
            hasFilters ? (
              <div className={ui.empty}>
                <b>No campaigns match these filters</b>
                <p>Try another name, vertical or external ID.</p>
                <Link href="/campaigns" className={ui.btn}>
                  Clear filters
                </Link>
              </div>
            ) : (
              <div className={ui.empty}>
                <b>No campaigns yet</b>
                <p>Create a campaign to configure payouts and availability.</p>
                <Link href="/campaigns/new" className={ui.btnPrimary}>
                  + New campaign
                </Link>
              </div>
            )
          ) : (
            <>
              <div className={ui.tableWrap}>
                <table className={ui.table}>
                  <caption className="afx-visually-hidden">Campaigns</caption>
                  <colgroup>
                    <col style={{ width: '21%' }} />
                    <col className={ui.colContact} style={{ width: '13%' }} />
                    <col style={{ width: '104px' }} />
                    <col style={{ width: '15%' }} />
                    <col style={{ width: '12%' }} />
                    <col className={ui.colCreated} style={{ width: '14%' }} />
                    <col style={{ width: '16%' }} />
                    <col style={{ width: '72px' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col">Campaign</th>
                      <th scope="col" className={ui.colContact}>
                        Vertical
                      </th>
                      <th scope="col">Status</th>
                      <th scope="col">Payout</th>
                      <th scope="col">Regions</th>
                      <th scope="col" className={ui.colCreated}>
                        Caps
                      </th>
                      <th scope="col">Run window</th>
                      <th scope="col">
                        <span className="afx-visually-hidden">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.value.items.map((campaign) => {
                      const win = runWindow(campaign, nowDate);
                      return (
                        <tr key={campaign.id}>
                          <td>
                            <span className={styles.cellStack}>
                              <Link href={`/campaigns/${campaign.id}`} className={`${styles.nameLink} ${ui.ellipsis}`}>
                                {campaign.name}
                              </Link>
                              <span className={`${ui.sub} ${ui.ellipsis}`}>
                                {campaignHostLabel(campaign.hostname)}
                                {campaign.external_campaign_id ? ` · ${campaign.external_campaign_id}` : ''}
                              </span>
                            </span>
                          </td>
                          <td className={ui.colContact}>
                            <span className={styles.cellStack}>
                              <span className={ui.ellipsis}>{campaign.vertical ?? '—'}</span>
                              <span className={`${ui.sub} ${ui.ellipsis}`}>{campaign.category ?? ''}</span>
                            </span>
                          </td>
                          <td>
                            <ClearStatusPill status={campaign.status} />
                          </td>
                          <td>
                            <span className={styles.cellStack}>
                              <b className={styles.capCell}>
                                {campaign.payout_amount == null ? '—' : `${campaign.payout_amount} ${campaign.payout_currency}`}
                              </b>
                              <span className={ui.sub}>{campaign.payout_model}</span>
                            </span>
                          </td>
                          <td>
                            {campaign.allowed_regions.length ? (
                              <span className={ui.chips}>
                                {campaign.allowed_regions.slice(0, 3).map((code) => (
                                  <span key={code} className={ui.chip}>
                                    {code}
                                  </span>
                                ))}
                                {campaign.allowed_regions.length > 3 ? (
                                  <span className={ui.chip} title={campaign.allowed_regions.join(', ')}>
                                    +{campaign.allowed_regions.length - 3}
                                  </span>
                                ) : null}
                              </span>
                            ) : (
                              <span className={ui.muted}>All</span>
                            )}
                          </td>
                          <td className={`${ui.colCreated} ${styles.capCell}`}>
                            <span className={ui.sub}>{capsLabel(campaign)}</span>
                          </td>
                          <td>
                            <span className={styles.cellStack}>
                              <b className={`${WIN_CLASS[win.tone]} ${ui.ellipsis}`}>{win.state}</b>
                              <span className={`${ui.sub} ${ui.ellipsis}`}>{windowText(campaign)}</span>
                            </span>
                          </td>
                          <td className={ui.num}>
                            <span className={ui.actionCluster}>
                              <DeleteRecordButton resource="campaigns" id={campaign.id} name={campaign.name} kind="campaign" />
                              <Link className={ui.openLink} href={`/campaigns/${campaign.id}`} aria-label={`Open ${campaign.name}`}>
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
              <ul className={ui.cards} aria-label="Campaigns">
                {result.value.items.map((campaign) => (
                  <li key={campaign.id} className={ui.mCard}>
                    <Link href={`/campaigns/${campaign.id}`}>
                      <span className={ui.mCardTop}>
                        <b>{campaign.name}</b>
                        <ClearStatusPill status={campaign.status} />
                      </span>
                      <span className={ui.sub}>
                        {payoutLabel(campaign)} · {campaign.allowed_regions.length ? campaign.allowed_regions.join(', ') : 'All regions'}
                      </span>
                      <span className={ui.sub}>{runWindow(campaign, nowDate).state}</span>
                    </Link>
                    <DeleteRecordButton resource="campaigns" id={campaign.id} name={campaign.name} kind="campaign" />
                  </li>
                ))}
              </ul>
              <div className={ui.pagination}>
                <PaginationBar
                  page={result.value.page}
                  totalPages={result.value.totalPages}
                  total={result.value.total}
                  pageSize={result.value.pageSize}
                  hrefForPage={tableHrefFactory('/campaigns', query)}
                />
              </div>
            </>
          )}
        </section>
        <p className={ui.note}>
          Allowed transitions: draft → active / archived · active → paused / archived · paused → active / archived · archived is terminal. Every
          create, update and status change is written to the audit log.
        </p>
      </div>
    </ClearAdminShell>
  );
}
