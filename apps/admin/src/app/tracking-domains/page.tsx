import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/auth/authorize';
import { formatAffiliateDateTime, loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { DeleteRecordButton } from '@/components/delete-record-button';
import { listTrackingDomains, type TrackingDomainRecord } from '@/lib/tracking-domains/domain-service';
import ui from '../clear-ui.module.css';

type ListResult = Awaited<ReturnType<typeof listTrackingDomains>>;

function readyLabel(row: TrackingDomainRecord): string {
  if (row.status === 'disabled') return 'Disabled';
  if (row.check_report?.ready && row.status === 'active') return 'Ready';
  return 'Not ready';
}

export default async function TrackingDomainsPage() {
  let profile;
  try {
    profile = await requirePermission('campaigns.manage');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') redirect('/login');
    redirect('/login?error=forbidden');
  }
  const [result, locale] = await Promise.all([listTrackingDomains(), loadAdminLocale()]);
  return (
    <TrackingDomainsScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      timezone={locale.timezone}
      result={result}
    />
  );
}

export function TrackingDomainsScreen({
  user,
  brand,
  timezone,
  result,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  timezone: string;
  result: ListResult;
}) {
  return (
    <ClearAdminShell brand={brand} activeHref="/tracking-domains" user={user} crumbs={[{ label: 'Tracking domains' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Tracking domains</h1>
            <p className={ui.lede}>Register a subdomain, verify DNS and TLS, then select it on a campaign.</p>
          </div>
          <Link href="/tracking-domains/new" className={ui.btnPrimary}>
            Add domain
          </Link>
        </header>
        {!result.ok ? (
          <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Could not load domains</b>
            <span>{result.error}</span>
          </div>
        ) : result.value.length === 0 ? (
          <p className={ui.note}>No tracking domains yet.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className={ui.table}>
              <thead>
                <tr>
                  <th scope="col">Hostname</th>
                  <th scope="col">Status</th>
                  <th scope="col">Last check</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {result.value.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <Link href={`/tracking-domains/${row.id}`}>{row.hostname}</Link>
                      {row.label ? <div className={ui.sub}>{row.label}</div> : null}
                    </td>
                    <td>{readyLabel(row)}</td>
                    <td>{row.last_checked_at ? formatAffiliateDateTime(row.last_checked_at, timezone) : 'Never'}</td>
                    <td>
                      <DeleteRecordButton resource="tracking-domains" id={row.id} name={row.hostname} kind="tracking domain" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ClearAdminShell>
  );
}
