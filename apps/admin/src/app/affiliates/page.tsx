import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import { managerOptionLabel } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { listAffiliates, listManagerOptions } from '@/lib/affiliates/affiliate-service';
import { formatAffiliateDate, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { paginateRows, tableHrefFactory } from '@/lib/table-query';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { AffiliatesTable } from '@/components/affiliates-table';
import styles from '../clear-ui.module.css';

type SearchParams = Promise<{
  q?: string;
  status?: string;
  manager?: string;
  sort?: string;
  page?: string;
  pageSize?: string;
}>;

type ManagerChoice = { id: string; label: string };

function byManager<T extends { name: string; manager_dba: string | null }>(rows: T[], sort?: string): T[] {
  if (sort !== 'manager' && sort !== '-manager') return rows;
  const dir = sort === 'manager' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const cmp = (a.manager_dba ?? '').localeCompare(b.manager_dba ?? '', undefined, { sensitivity: 'base' });
    if (cmp) return cmp * dir;
    return a.name.localeCompare(b.name) * dir;
  });
}

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'inactive', label: 'Inactive' },
] as const;

const PAGE_SIZES = [10, 25, 50, 100];

export default async function AffiliatesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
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

  const params = await searchParams;
  const showManagerFilter = profile.role === 'admin' || profile.role === 'super_admin';
  const manager = showManagerFilter ? params.manager : undefined;
  // Rows use the same filtered query as before; the unfiltered-by-status query
  // only feeds the counts on the status tabs.
  const [result, allStatuses, locale, managerOptions] = await Promise.all([
    listAffiliates({ q: params.q, status: params.status, manager }),
    params.status ? listAffiliates({ q: params.q, manager }) : Promise.resolve(null),
    loadAdminLocale(),
    showManagerFilter ? listManagerOptions() : Promise.resolve([]),
  ]);
  return (
    <AffiliatesListScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      params={params}
      result={result}
      allStatuses={allStatuses}
      showManagerFilter={showManagerFilter}
      managers={managerOptions.map((option) => ({
        id: option.id,
        label: managerOptionLabel(option.company_name, option.display_name),
      }))}
    />
  );
}

type ListResult = Awaited<ReturnType<typeof listAffiliates>>;

export function AffiliatesListScreen({
  user,
  brand,
  timezone,
  params,
  result,
  allStatuses,
  showManagerFilter = false,
  managers = [],
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  params: { q?: string; status?: string; manager?: string; sort?: string; page?: string; pageSize?: string };
  result: ListResult;
  allStatuses: ListResult | null;
  showManagerFilter?: boolean;
  managers?: ManagerChoice[];
}) {
  const sorted = result.ok ? byManager(result.value, params.sort) : [];
  const page = result.ok
    ? paginateRows(sorted, { page: params.page, pageSize: params.pageSize })
    : null;
  const query = {
    q: params.q,
    status: params.status,
    manager: params.manager,
    sort: params.sort,
    pageSize: params.pageSize,
  };
  const countSource = allStatuses ?? result;
  const counts: Record<string, number> | null = countSource.ok
    ? {
        '': countSource.value.length,
        active: countSource.value.filter((row) => row.status === 'active').length,
        suspended: countSource.value.filter((row) => row.status === 'suspended').length,
        inactive: countSource.value.filter((row) => row.status === 'inactive').length,
      }
    : null;
  const filtered = Boolean(params.q?.trim() || params.status || params.manager);
  const rows =
    page?.items.map((row) => ({ ...row, createdLabel: formatAffiliateDate(row.created_at, timezone) })) ?? [];
  const currentStatus = params.status ?? '';

  return (
    <ClearAdminShell
      brand={brand}
      activeHref="/affiliates"
      user={user}
      crumbs={[{ label: 'Partners' }, { label: 'Affiliates' }]}
    >
      <div className={styles.page}>
        <header className={styles.header}>
          <div className={styles.headerText}>
            <h1 className={styles.title}>Affiliates</h1>
            <p className={styles.lede}>Create, edit, activate and suspend affiliate organizations.</p>
          </div>
          <div className={styles.headerActions}>
            <Link href="/affiliates/new" className={styles.btnPrimary}>
              + New affiliate
            </Link>
          </div>
        </header>

        <section className={styles.card} aria-label="Affiliate companies">
          <div className={styles.toolbar}>
            <nav className={styles.tabs} aria-label="Filter by status">
              {STATUS_TABS.map((tab) => (
                <Link
                  key={tab.value || 'all'}
                  className={styles.tab}
                  href={buildTableHref('/affiliates', { q: params.q, pageSize: params.pageSize, manager: params.manager, sort: params.sort }, { status: tab.value || undefined })}
                  aria-current={currentStatus === tab.value ? 'page' : undefined}
                >
                  {tab.label}
                  {counts ? <span className={styles.tabCount}>{counts[tab.value] ?? 0}</span> : null}
                </Link>
              ))}
            </nav>
            <form method="get" role="search" className={styles.search}>
              {params.status && ['active', 'suspended', 'inactive'].includes(params.status) ? (
                <input type="hidden" name="status" value={params.status} />
              ) : null}
              {params.sort ? <input type="hidden" name="sort" value={params.sort} /> : null}
              <label className={styles.searchBox}>
                <span>Search</span>
                <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Name, email, external ID" />
              </label>
              {showManagerFilter ? (
                <label>
                  <span className="afx-visually-hidden">Manager</span>
                  <SearchSelect name="manager" defaultValue={params.manager ?? ''} className={styles.pageSize}>
                    <option value="">All managers</option>
                    <option value="none">Unassigned</option>
                    {managers.map((manager) => (
                      <option key={manager.id} value={manager.id}>
                        {manager.label}
                      </option>
                    ))}
                  </SearchSelect>
                </label>
              ) : null}
              <label>
                <span className="afx-visually-hidden">Rows per page</span>
                <SearchSelect name="pageSize" defaultValue={String(page?.pageSize ?? 25)} className={styles.pageSize}>
                  {PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size} / page
                    </option>
                  ))}
                </SearchSelect>
              </label>
              <button type="submit" className={styles.btn}>
                Apply
              </button>
            </form>
          </div>

          {!result.ok ? (
            <div className={styles.errorBox} role="alert">
              <b>Unable to load affiliates</b>
              <p>{result.error}</p>
            </div>
          ) : !page || page.items.length === 0 ? (
            filtered ? (
              <div className={styles.empty}>
                <b>No affiliates match these filters</b>
                <p>Try another name, email or external ID.</p>
                <Link href="/affiliates" className={styles.btn}>
                  Clear filters
                </Link>
              </div>
            ) : (
              <div className={styles.empty}>
                <b>No affiliates yet</b>
                <p>Create an affiliate and choose Adafftech or Adtekneka. They sign in on that company’s site.</p>
                <Link href="/affiliates/new" className={styles.btnPrimary}>
                  + New affiliate
                </Link>
              </div>
            )
          ) : (
            <>
              <AffiliatesTable
                rows={rows}
                managerSortHref={buildTableHref(
                  '/affiliates',
                  { q: params.q, status: params.status, manager: params.manager, pageSize: params.pageSize },
                  { sort: params.sort === 'manager' ? '-manager' : 'manager' },
                )}
              />
              <div className={styles.pagination}>
                <PaginationBar
                  page={page.page}
                  totalPages={page.totalPages}
                  total={page.total}
                  pageSize={page.pageSize}
                  hrefForPage={tableHrefFactory('/affiliates', query)}
                />
              </div>
            </>
          )}
        </section>
        <p className={styles.note}>
          Suspend or deactivate locks linked portal users. Every create, update, status change, password change and password
          reset is written to the audit log.
        </p>
      </div>
    </ClearAdminShell>
  );
}
