import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, PaginationBar, SearchSelect } from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import { listAffiliates } from '@/lib/affiliates/affiliate-service';
import { formatAffiliateDate, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { paginateRows, tableHrefFactory } from '@/lib/table-query';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { AffiliatesTable } from '@/components/affiliates-table';
import styles from '../clear-ui.module.css';

type SearchParams = Promise<{
  q?: string;
  status?: string;
  page?: string;
  pageSize?: string;
}>;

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
  // Rows use the same filtered query as before; the unfiltered-by-status query
  // only feeds the counts on the status tabs.
  const [result, allStatuses, locale] = await Promise.all([
    listAffiliates({ q: params.q, status: params.status }),
    params.status ? listAffiliates({ q: params.q }) : Promise.resolve(null),
    loadAdminLocale(),
  ]);
  return (
    <AffiliatesListScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      params={params}
      result={result}
      allStatuses={allStatuses}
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
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  params: { q?: string; status?: string; page?: string; pageSize?: string };
  result: ListResult;
  allStatuses: ListResult | null;
}) {
  const page = result.ok
    ? paginateRows(result.value, { page: params.page, pageSize: params.pageSize })
    : null;
  const query = {
    q: params.q,
    status: params.status,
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
  const filtered = Boolean(params.q?.trim() || params.status);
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
                  href={buildTableHref('/affiliates', { q: params.q, pageSize: params.pageSize }, { status: tab.value || undefined })}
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
              <label className={styles.searchBox}>
                <span>Search</span>
                <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Name, email, external ID" />
              </label>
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
                <p>Create an affiliate company to invite portal users.</p>
                <Link href="/affiliates/new" className={styles.btnPrimary}>
                  + New affiliate
                </Link>
              </div>
            )
          ) : (
            <>
              <AffiliatesTable rows={rows} />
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
          Suspend or deactivate locks linked portal users. Every create, update, status change, invite and password reset is
          written to the audit log.
        </p>
      </div>
    </ClearAdminShell>
  );
}
