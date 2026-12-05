import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildTableHref, DateTimePicker, PaginationBar, SearchSelect } from '@affluxa/ui';
import { readAuditFieldChanges, summarizeAuditChanges } from '@affluxa/shared';
import { requirePermission } from '@/lib/auth/authorize';
import { getAuditGovernanceNotes, listAuditLogs } from '@/lib/audit/audit-service';
import { loadActorNames, type ActorName } from '@/lib/audit/actor-names';
import { loadAdminLocale } from '@/lib/affiliates/affiliate-view';
import { tableHrefFactory } from '@/lib/table-query';
import { AUDIT_DOMAINS, AUDIT_RESOURCE_TYPES, auditQuickRanges, countRedacted, formatMetadata, istInputToIso, istParts, resourceLink } from '@/lib/audit/audit-view';
import { ClearAdminShell } from '@/components/clear-admin-shell';
import { AuditLogsTable, type AuditRow } from '@/components/audit-logs-table';
import ui from '../clear-ui.module.css';
import styles from './audit-logs.module.css';

type Params = {
  q?: string;
  resource_type?: string;
  action?: string;
  actor_id?: string;
  correlation_id?: string;
  /** Optional date range (additive; listAuditLogs has always supported it). */
  from?: string;
  to?: string;
  page?: string;
  pageSize?: string;
};

type SearchParams = Promise<Params>;
type Result = Awaited<ReturnType<typeof listAuditLogs>>;

const PAGE_SIZES = [10, 25, 50, 100];

/** Request time on the server (passed down so the screen stays pure). */
function requestTime(): string {
  return new Date().toISOString();
}

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  let profile;
  try {
    profile = await requirePermission('audit.read');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
    if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') {
      redirect('/login');
    }
    redirect('/login?error=forbidden');
  }

  const params = await searchParams;
  const governance = getAuditGovernanceNotes();
  const [result, locale] = await Promise.all([
    listAuditLogs({
      q: params.q,
      resource_type: params.resource_type,
      action: params.action,
      actor_id: params.actor_id,
      correlation_id: params.correlation_id,
      // from/to come from IST datetime inputs; convert to UTC bounds.
      from: istInputToIso(params.from, 'from'),
      to: istInputToIso(params.to, 'to'),
      page: params.page,
      pageSize: params.pageSize,
    }),
    loadAdminLocale(),
  ]);
  const actors = result.ok ? await loadActorNames(result.value.items.map((item) => item.actor_id)) : {};

  return (
    <AuditLogsScreen
      user={{ name: profile.display_name || profile.email || profile.id, detail: profile.role, grants: profile.grants }}
      brand={locale.brand}
      now={requestTime()}
      params={params}
      governance={governance}
      result={result}
      actors={actors}
    />
  );
}

export function AuditLogsScreen({
  user,
  brand,
  now,
  params,
  governance,
  result,
  actors,
}: {
  user: { name: string; detail?: string; grants?: readonly string[] };
  brand: string;
  now: string;
  params: Params;
  governance: { retention_days: number; tamper_resistance: string };
  result: Result;
  actors: Record<string, ActorName>;
}) {
  const query = {
    q: params.q,
    resource_type: params.resource_type,
    action: params.action,
    actor_id: params.actor_id,
    correlation_id: params.correlation_id,
    from: params.from,
    to: params.to,
    pageSize: params.pageSize,
  };
  const href = (patch: Partial<Record<keyof typeof query, string | undefined>>) => {
    const next = { ...query, ...patch };
    return buildTableHref('/audit-logs', next, {});
  };

  const rows: AuditRow[] = result.ok
    ? result.value.items.map((item) => {
        const when = istParts(item.created_at);
        const link = resourceLink(item.resource_type, item.resource_id);
        const actor = item.actor_id ? actors[item.actor_id] : undefined;
        const changes = readAuditFieldChanges(item.metadata);
        return {
          id: item.id,
          day: when.day,
          time: when.time,
          full: when.full,
          action: item.action,
          resourceType: item.resource_type,
          resourceId: item.resource_id,
          resourceHref: link?.href ?? null,
          resourcePage: link?.label ?? null,
          actorId: item.actor_id,
          actorName: actor?.name ?? null,
          actorRole: actor?.role ?? null,
          correlationId: item.correlation_id,
          // The correlation filter matches metadata.correlation_id (correlationId in memory mode),
          // so only link IDs that came from there; the chain link drops the other filters.
          correlationHref:
            item.correlation_id && item.metadata.correlation_id === item.correlation_id
              ? `/audit-logs?correlation_id=${encodeURIComponent(item.correlation_id)}`
              : null,
          before: item.before_summary,
          after: item.after_summary,
          changes,
          summary: summarizeAuditChanges(changes),
          metadata: formatMetadata(item.metadata),
          metadataLine: summarizeAuditChanges(changes, 6),
          redacted: countRedacted(item.metadata),
        };
      })
    : [];

  const active: Array<{ key: keyof typeof query; label: string }> = [
    { key: 'q', label: params.q ? `Search: ${params.q}` : '' },
    { key: 'action', label: params.action ? `Action: ${params.action}` : '' },
    { key: 'resource_type', label: params.resource_type ? `Resource: ${params.resource_type}` : '' },
    { key: 'actor_id', label: params.actor_id ? `Actor: ${actors[params.actor_id]?.name ?? params.actor_id.slice(0, 8)}` : '' },
    { key: 'correlation_id', label: params.correlation_id ? `Correlation: ${params.correlation_id}` : '' },
    { key: 'from', label: params.from ? `From ${params.from.replace('T', ' ')}` : '' },
    { key: 'to', label: params.to ? `To ${params.to.replace('T', ' ')}` : '' },
  ].filter((chip): chip is { key: keyof typeof query; label: string } => Boolean(chip.label));
  const hasFilters = active.length > 0;
  const pageSize = result.ok ? result.value.pageSize : 25;
  const pageSizes = PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [...PAGE_SIZES, pageSize].sort((a, b) => a - b);
  const actorOptions = Object.entries(actors);

  return (
    <ClearAdminShell brand={brand} activeHref="/audit-logs" user={user} crumbs={[{ label: 'Platform' }, { label: 'Audit logs' }]}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Audit logs</h1>
            <p className={ui.lede}>Search admin actions with redacted metadata. Retention {governance.retention_days} days.</p>
          </div>
        </header>

        <p className={styles.governance}>
          <span aria-hidden="true">🔒</span>
          <span>
            <b>Append-only.</b> {governance.tamper_resistance}
          </span>
        </p>

        {result.ok ? (
          <div className={ui.kpis}>
            <div className={ui.kpi}>
              <span>Events</span>
              <b>{result.value.total}</b>
              <small>{hasFilters ? 'Matching filters' : 'All retained events'}</small>
            </div>
            <div className={ui.kpi}>
              <span>On this page</span>
              <b>{rows.length}</b>
              <small>
                Page {result.value.page} of {Math.max(result.value.totalPages, 1)}
              </small>
            </div>
            <div className={ui.kpi}>
              <span>Actors</span>
              <b>{new Set(rows.map((r) => r.actorId).filter(Boolean)).size}</b>
              <small>On this page</small>
            </div>
            <div className={ui.kpi}>
              <span>Redacted values</span>
              <b>{rows.reduce((sum, r) => sum + r.redacted, 0)}</b>
              <small>Sensitive keys hidden on this page</small>
            </div>
          </div>
        ) : null}

        <section className={ui.card} aria-label="Audit events">
          <form method="get" role="search" className={styles.filters}>
            <label className={styles.box}>
              <span>Search</span>
              <input type="search" name="q" defaultValue={params.q ?? ''} placeholder="Search logs" />
            </label>
            <label className={styles.box}>
              <span>Action</span>
              <input name="action" className={styles.mid} defaultValue={params.action ?? ''} placeholder="e.g. invoice.payment" />
            </label>
            <label className={styles.box}>
              <span>Resource type</span>
              <SearchSelect name="resource_type" defaultValue={params.resource_type ?? ''}>
                <option value="">All</option>
                {AUDIT_RESOURCE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
                {params.resource_type && !(AUDIT_RESOURCE_TYPES as readonly string[]).includes(params.resource_type) ? (
                  <option value={params.resource_type}>{params.resource_type}</option>
                ) : null}
              </SearchSelect>
            </label>
            <label className={styles.box}>
              <span>Actor ID</span>
              <input name="actor_id" className={styles.mid} list="audit-actors" defaultValue={params.actor_id ?? ''} placeholder="UUID" />
              <datalist id="audit-actors">
                {actorOptions.map(([id, actor]) => (
                  <option key={id} value={id}>
                    {actor.name}
                  </option>
                ))}
              </datalist>
            </label>
            <label className={styles.box}>
              <span>Correlation ID</span>
              <input name="correlation_id" className={styles.mid} defaultValue={params.correlation_id ?? ''} placeholder="req_… / job_…" />
            </label>
            <label className={styles.box}>
              <span>From</span>
              <DateTimePicker bare label="From" name="from" defaultValue={params.from ?? ''} />
            </label>
            <label className={styles.box}>
              <span>To</span>
              <DateTimePicker bare label="To" name="to" defaultValue={params.to ?? ''} />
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
              Filter
            </button>
          </form>

          <div className={styles.ranges}>
            <span className={styles.label}>Range</span>
            {auditQuickRanges(now).map((range) => (
              <Link key={range.label} href={href({ from: range.from, to: undefined })} aria-current={params.from === range.from && !params.to ? 'true' : undefined}>
                {range.label}
              </Link>
            ))}
            <span className={styles.label} style={{ marginLeft: 8 }}>
              Domain
            </span>
            {AUDIT_DOMAINS.map((domain) => (
              <Link key={domain} href={href({ action: params.action === domain ? undefined : domain })} aria-current={params.action === domain ? 'true' : undefined}>
                {domain}
              </Link>
            ))}
          </div>

          {hasFilters ? (
            <div className={styles.activeChips}>
              {active.map((chip) => (
                <Link key={chip.key} href={href({ [chip.key]: undefined })} aria-label={`Remove filter ${chip.label}`}>
                  {chip.label} <span aria-hidden="true">✕</span>
                </Link>
              ))}
              <Link href="/audit-logs" className={ui.cardLink}>
                Clear all
              </Link>
            </div>
          ) : null}

          {params.correlation_id ? (
            <p className={styles.chain}>
              <b>Correlation chain</b> · events whose metadata.correlation_id is <span className={ui.mono}>{params.correlation_id}</span>, newest first.
            </p>
          ) : null}

          {!result.ok ? (
            <div className={ui.errorBox} role="alert">
              <b>Unable to load audit logs</b>
              <p>{result.error}</p>
            </div>
          ) : result.value.items.length === 0 ? (
            hasFilters ? (
              <div className={ui.empty}>
                <b>No events match these filters</b>
                <Link href="/audit-logs" className={ui.btn}>
                  Clear filters
                </Link>
              </div>
            ) : (
              <div className={ui.empty}>
                <b>No audit events</b>
                <p>Sensitive edits will appear here with redacted metadata.</p>
              </div>
            )
          ) : (
            <>
              <AuditLogsTable rows={rows} />
              <div className={ui.pagination}>
                <PaginationBar
                  page={result.value.page}
                  totalPages={result.value.totalPages}
                  total={result.value.total}
                  pageSize={result.value.pageSize}
                  hrefForPage={tableHrefFactory('/audit-logs', query)}
                />
              </div>
            </>
          )}
        </section>
        <p className={ui.note}>Times and the From / To filters are in IST (Asia/Calcutta). Click a correlation ID to see every event in that chain.</p>
      </div>
    </ClearAdminShell>
  );
}
