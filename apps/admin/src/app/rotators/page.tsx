import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import { ROTATOR_STATUSES, type RotatorRecord } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listRotators } from '@/lib/rotators/rotator-service';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { paginateRows, tableHrefFactory } from '@/lib/table-query';
import { ROTATOR_STATUS_TONE, cap, localTime } from '@/lib/rotators/rotator-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { RotatorLinkCopy } from '@/components/rotator-link-copy';
import ui from '../clear-ui.module.css';
import styles from './rotators.module.css';

type Params = {
  q?: string;
  status?: string;
  page?: string;
  pageSize?: string;
};

type SearchParams = Promise<Params>;
type ListResult = Awaited<ReturnType<typeof listRotators>>;

const PAGE_SIZES = [10, 25, 50, 100];

/** Request time on the server (passed down so the screen stays pure). */
function requestTime(): string {
  return new Date().toISOString();
}

export default async function RotatorsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  let profile;
  try {
    profile = await requirePermission('rotators.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const [result, counts, locale] = await Promise.all([
    listRotators({ q: params.q, status: params.status }),
    // Same search without the status filter, only for the tab counts.
    params.status ? listRotators({ q: params.q }).catch(() => null) : null,
    loadAdminLocale(),
  ]);

  return (
    <RotatorsListScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      now={requestTime()}
      params={params}
      result={result}
      countRows={params.status ? (counts && counts.ok ? counts.value : null) : result.ok ? result.value : null}
    />
  );
}

export function RotatorsListScreen({
  user,
  brand,
  now,
  params,
  result,
  countRows,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  /** Server time (ISO) for each rotator's local time. */
  now: string;
  params: Params;
  result: ListResult;
  /** Rotators for the same search without the status filter (tab counts); null hides counts. */
  countRows: RotatorRecord[] | null;
}) {
  const page = result.ok ? paginateRows(result.value, { page: params.page, pageSize: params.pageSize }) : null;
  const query = { q: params.q, status: params.status, pageSize: params.pageSize };
  const { status: _omit, ...withoutStatus } = query;
  void _omit;
  const count = (status: string) => (countRows ? (status ? countRows.filter((r) => r.status === status).length : countRows.length) : null);
  const hasFilters = Boolean(params.q?.trim() || params.status);
  const pageSize = page?.pageSize ?? 25;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);
  const timezones = new Set((countRows ?? []).map((r) => r.timezone)).size;

  return (
    <ClearAdminShell brand={brand} activeHref="/rotators" user={user} crumbs={[{ label: 'Traffic' }, { label: 'Link Rotators' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Link rotators</h1>
            <p className={ui.lede}>Weighted destination rotation with global accepted-lead caps and fallback.</p>
          </div>
          <div className={ui.headerActions}>
            <Link href="/tracking-links" className={ui.btn}>
              Tracking links
            </Link>
            <Link href="/rotators/new" className={ui.btnPrimary}>
              New rotator
            </Link>
          </div>
        </header>

        {countRows ? (
          <div className={ui.kpis}>
            <div className={ui.kpi}>
              <span>Rotators</span>
              <b>{countRows.length}</b>
              <small>{params.q?.trim() ? 'Matching search' : 'All statuses'}</small>
            </div>
            <div className={ui.kpi}>
              <span>Active</span>
              <b>{count('active')}</b>
              <small>Routing clicks now</small>
            </div>
            <div className={ui.kpi}>
              <span>Paused · draft</span>
              <b>{(count('paused') ?? 0) + (count('draft') ?? 0)}</b>
              <small>Not routing</small>
            </div>
            <div className={ui.kpi}>
              <span>Timezones</span>
              <b>{timezones}</b>
              <small>Business days for caps</small>
            </div>
          </div>
        ) : null}

        <section className={ui.card} aria-label="Link rotators">
          <div className={ui.toolbar}>
            <nav className={ui.tabs} aria-label="Filter by status">
              {[{ value: '', label: 'All' }, ...ROTATOR_STATUSES.map((s) => ({ value: s, label: cap(s) }))].map((tab) => {
                const n = count(tab.value);
                return (
                  <Link
                    key={tab.value || 'all'}
                    className={ui.tab}
                    href={buildTableHref('/rotators', withoutStatus, { status: tab.value || undefined })}
                    aria-current={(params.status ?? '') === tab.value ? 'page' : undefined}
                  >
                    {tab.label}
                    {n != null ? <span className={ui.tabCount}>{n}</span> : null}
                  </Link>
                );
              })}
            </nav>
            {hasFilters ? (
              <Link href="/rotators" className={`${ui.cardLink} ${ui.pushRight}`}>
                Clear filters
              </Link>
            ) : null}
          </div>
          <form method="get" role="search" className={styles.filters}>
            {params.status ? <input type="hidden" name="status" value={params.status} /> : null}
            <label className={styles.box}>
              <span>Search</span>
              <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Name or slug" />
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
              <b>Unable to load rotators</b>
              <p>{result.error}</p>
            </div>
          ) : !page || page.items.length === 0 ? (
            hasFilters ? (
              <div className={ui.empty}>
                <b>No rotators match these filters</b>
                <Link href="/rotators" className={ui.btn}>
                  Clear filters
                </Link>
              </div>
            ) : (
              <div className={ui.empty}>
                <b>No rotators yet</b>
                <p>Create a rotator, add weighted destinations, then share /r/{'{slug}'} links.</p>
                <Link href="/rotators/new" className={ui.btnPrimary}>
                  New rotator
                </Link>
              </div>
            )
          ) : (
            <>
              <div className={ui.tableWrap}>
                <table className={ui.table}>
                  <caption className="afx-visually-hidden">Link rotators</caption>
                  <colgroup>
                    <col style={{ width: '30%' }} />
                    <col style={{ width: '30%' }} />
                    <col style={{ width: '110px' }} />
                    <col className={ui.colCreated} style={{ width: '20%' }} />
                    <col style={{ width: '84px' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Public link</th>
                      <th scope="col">Status</th>
                      <th scope="col" className={ui.colCreated}>
                        Timezone
                      </th>
                      <th scope="col">
                        <span className="afx-visually-hidden">Open</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.items.map((rotator) => {
                      const local = localTime(now, rotator.timezone);
                      return (
                        <tr key={rotator.id}>
                          <td>
                            <Link href={`/rotators/${rotator.id}`} className={`${ui.ellipsis}`} style={{ fontWeight: 700, color: 'inherit' }}>
                              {rotator.name}
                            </Link>
                          </td>
                          <td>
                            <RotatorLinkCopy slug={rotator.slug} />
                          </td>
                          <td>
                            <span className={`${ui.pill} ${ui[ROTATOR_STATUS_TONE[rotator.status] ?? 'tone-archived']}`}>{cap(rotator.status)}</span>
                          </td>
                          <td className={ui.colCreated}>
                            <span className={styles.cellStack}>
                              <span className={ui.ellipsis}>{rotator.timezone}</span>
                              {local ? <span className={ui.sub}>{local} local</span> : null}
                            </span>
                          </td>
                          <td className={ui.num}>
                            <span className={ui.actionCluster}>
                              <DeleteRecordButton resource="rotators" id={rotator.id} name={rotator.name} kind="rotator" />
                              <Link className={ui.openLink} href={`/rotators/${rotator.id}`} aria-label={`Open ${rotator.name}`}>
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
              <ul className={ui.cards} aria-label="Link rotators">
                {page.items.map((rotator) => (
                  <li key={rotator.id}>
                    <Link className={ui.mCard} href={`/rotators/${rotator.id}`}>
                      <span className={ui.mCardTop}>
                        <b>{rotator.name}</b>
                        <span className={`${ui.pill} ${ui[ROTATOR_STATUS_TONE[rotator.status] ?? 'tone-archived']}`}>{cap(rotator.status)}</span>
                      </span>
                      <span className={`${ui.sub} ${ui.mono}`}>/r/{rotator.slug}</span>
                      <span className={ui.sub}>{rotator.timezone}</span>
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
                  hrefForPage={tableHrefFactory('/rotators', query)}
                />
              </div>
            </>
          )}
        </section>
        <p className={ui.note}>
          Only active rotators route clicks. Caps count accepted leads per business day in each rotator&apos;s timezone; when every regular destination is
          capped, the fallback takes the traffic.
        </p>
      </div>
    </ClearAdminShell>
  );
}
