import Link from 'next/link';
import { buildTableHref, SearchSelect } from '@affluxa/ui';
import { requirePortalPage } from '@/lib/affiliate-portal/portal-page';
import { listAffiliateNotificationDeliveries, listAffiliateOwnLinks } from '@/lib/affiliate-portal/portal-service';
import { formatAffiliateDateTime } from '@/lib/affiliates/affiliate-view';
import { firstName, greetingFor } from '@/lib/format';
import {
  DELIVERY_LIMIT,
  DELIVERY_OUTCOME_TABS,
  deliveryCounts,
  deliveryEventOptions,
  filterPortalDeliveries,
  parseLogsParams,
  toPortalDeliveryRows,
  type PortalDeliveryRow,
  type PortalLogsParams,
} from '@/lib/affiliate-portal/notifications-view';
import { PortalShell } from '@/components/portal-shell';
import { PortalDeliveryTable } from '@/components/portal-delivery-table';
import ui from '../../../clear-ui.module.css';
import styles from '../portal-notifications.module.css';

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const PATH = '/portal/notifications/logs';
const BACK = '/portal/notifications';
const REDACTION_NOTE = 'Only a short, redacted summary of each message is kept — never customer details.';

export default async function PortalNotificationLogsPage({ searchParams }: { searchParams: Promise<PortalLogsParams> }) {
  const ctx = await requirePortalPage('affiliate.notifications.manage_self', PATH);
  const affiliateId = ctx.profile.affiliate_id;
  const [params, deliveries, links] = await Promise.all([
    searchParams,
    listAffiliateNotificationDeliveries(affiliateId).catch((): Result<never> => ({ ok: false, error: 'UNAVAILABLE' })),
    listAffiliateOwnLinks(affiliateId).catch(() => null),
  ]);
  const campaignCount = links && links.ok ? links.value.campaigns.length : 0;

  return (
    <PortalNotificationLogsScreen
      shell={{
        user: ctx.user,
        company: { name: ctx.company.name, detail: `${campaignCount} active campaign${campaignCount === 1 ? '' : 's'} · ${ctx.currency}` },
        brand: ctx.brand,
        greeting: `${greetingFor(ctx.timezone)}, ${firstName(ctx.user.name)}`,
      }}
      params={params}
      deliveries={
        deliveries.ok
          ? { ok: true, value: toPortalDeliveryRows(deliveries.value, (iso) => formatAffiliateDateTime(iso, ctx.timezone)) }
          : { ok: false, error: deliveries.error }
      }
    />
  );
}

export function PortalNotificationLogsScreen({
  shell,
  params,
  deliveries,
}: {
  shell: { user: { name: string; email?: string | null }; company: { name: string; detail?: string }; brand: string; greeting: string };
  params: PortalLogsParams;
  /** Already formatted, newest first, capped at DELIVERY_LIMIT. Filtering happens here, from the URL. */
  deliveries: Result<PortalDeliveryRow[]>;
}) {
  const filters = parseLogsParams(params);
  const all = deliveries.ok ? deliveries.value : [];
  const base = filterPortalDeliveries(all, filters);
  const rows = filters.outcome ? base.filter((row) => row.outcome === filters.outcome) : base;
  const counts = deliveryCounts(all);
  const hasFilters = Boolean(filters.outcome || filters.event || filters.q);
  const query = { outcome: filters.outcome, event: filters.event, q: filters.q };

  return (
    <PortalShell activeHref={PATH} user={shell.user} company={shell.company} brand={shell.brand} greeting={shell.greeting}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <Link href={BACK} className={ui.back}>
              ← Back to notifications
            </Link>
            <h1 className={ui.title}>Notification logs</h1>
            <p className={ui.lede}>WhatsApp messages sent to you, newest first. {REDACTION_NOTE}</p>
          </div>
        </header>

        {!deliveries.ok ? (
          <div className={ui.errorBox} role="alert">
            <b>Notification logs unavailable</b>
            <p>Your preferences are fine — only the logs couldn’t be loaded.</p>
            <Link href={buildTableHref(PATH, query)} className={ui.btn} style={{ alignSelf: 'flex-start' }}>
              Retry
            </Link>
          </div>
        ) : (
          <>
            <div className={ui.kpis}>
              <div className={ui.kpi}>
                <span>Messages</span>
                <b>{counts.total}</b>
                <small>Latest {DELIVERY_LIMIT}</small>
              </div>
              <div className={ui.kpi}>
                <span>Delivered</span>
                <b style={{ color: 'var(--p-ok)' }}>{counts.delivered}</b>
              </div>
              <div className={ui.kpi}>
                <span>Failed</span>
                <b style={{ color: 'var(--p-bad)' }}>{counts.failed}</b>
              </div>
              <div className={ui.kpi}>
                <span>Not sent</span>
                <b style={{ color: 'var(--p-mute)' }}>{counts.skipped}</b>
              </div>
            </div>

            <section className={ui.card} aria-label="Notification logs">
              <div className={ui.toolbar}>
                <nav className={ui.tabs} aria-label="Filter by result">
                  {DELIVERY_OUTCOME_TABS.map((tab) => (
                    <Link
                      key={tab.value || 'all'}
                      className={ui.tab}
                      href={buildTableHref(PATH, query, { outcome: tab.value || undefined })}
                      aria-current={filters.outcome === tab.value ? 'page' : undefined}
                    >
                      {tab.label}
                      <span className={ui.tabCount}>{tab.value ? base.filter((row) => row.outcome === tab.value).length : base.length}</span>
                    </Link>
                  ))}
                </nav>
                <form method="get" action={PATH} role="search" className={`${ui.search} ${styles.logFilters}`}>
                  {filters.outcome ? <input type="hidden" name="outcome" value={filters.outcome} /> : null}
                  <label>
                    <span className="afx-visually-hidden">Event</span>
                    <SearchSelect name="event" defaultValue={filters.event} className={`${ui.pageSize} ${styles.eventSelect}`}>
                      <option value="">All events</option>
                      {deliveryEventOptions(all, filters.event).map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </SearchSelect>
                  </label>
                  <label className={ui.searchBox}>
                    <span>Search</span>
                    <input type="search" name="q" defaultValue={filters.q} placeholder="Lead ID or message" maxLength={100} />
                  </label>
                  <button type="submit" className={ui.btn}>
                    Apply
                  </button>
                  {hasFilters ? (
                    <Link href={PATH} className={ui.cardLink}>
                      Clear
                    </Link>
                  ) : null}
                </form>
              </div>

              {all.length === 0 ? (
                <div className={ui.emptySm}>
                  <b>No messages yet.</b>
                  <p>WhatsApp messages sent to you show up here.</p>
                </div>
              ) : rows.length === 0 ? (
                <div className={ui.emptySm}>
                  <b>{filters.outcome && base.length ? 'No messages with this result' : 'No messages match these filters'}</b>
                  <p>
                    <Link href={PATH} className={ui.cardLink}>
                      Show all messages
                    </Link>
                  </p>
                </div>
              ) : (
                <PortalDeliveryTable rows={rows} />
              )}
              <p className={ui.note}>
                {rows.length} of {all.length} message{all.length === 1 ? '' : 's'} · latest {DELIVERY_LIMIT} · {REDACTION_NOTE}
              </p>
            </section>
          </>
        )}
      </div>
    </PortalShell>
  );
}
