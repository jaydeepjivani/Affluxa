import Link from 'next/link';
import {
  roleHasPermission,
  type AffiliateDashboardAggregates,
  type AffiliateInvoiceSummary,
  type AffiliateMetricPeriod,
  type AffiliateSubidField,
} from '@affluxa/shared';
import { requirePortalPage } from '@/lib/affiliate-portal/portal-page';
import { loadRecordNames } from '@/lib/analytics/record-names';
import {
  getAffiliateDashboard,
  listAffiliateInvoices,
  listAffiliateOwnLinks,
  listAffiliatePostbackLogs,
  listAffiliatePostbacks,
} from '@/lib/affiliate-portal/portal-service';
import {
  INVOICE_STATUS_LABEL,
  INVOICE_STATUS_TONE,
  PORTAL_BREAKDOWNS,
  PORTAL_PERIODS,
  PORTAL_SUBIDS,
  breakdownRows,
  dashboardCampaignLinks,
  dashboardHref,
  isEmptyDashboard,
  latestInvoice,
  portalBreakdown,
  portalPeriod,
  portalSubid,
  postbackHealth,
  type BreakdownKind,
  type PostbackHealth,
} from '@/lib/affiliate-portal/dashboard-view';
import { activeCampaignsDetail } from '@/lib/affiliate-portal/links-view';
import { leadFunnel } from '@/lib/analytics/dashboard-view';
import { firstName, formatCount, formatDate, formatMoney, formatRate, greetingFor } from '@/lib/format';
import { PortalShell } from '@/components/portal-shell';
import { CopyButton } from '@/components/copy-button';
import ui from '../../clear-ui.module.css';
import styles from './dashboard.module.css';

type SearchParams = Promise<{ period?: string; by?: string; sub?: string }>;
type DashboardResult = { ok: true; value: AffiliateDashboardAggregates } | { ok: false; error: string; status?: number };

export type QuickLink = { key: string; name: string; kind: string; url: string };
/** undefined → card hidden (permission not granted). */
export type QuickCard<T> = { ok: true; value: T } | { ok: false } | undefined;
export type InvoiceCard = Pick<
  AffiliateInvoiceSummary,
  'id' | 'invoice_reference' | 'period_start' | 'period_end' | 'currency' | 'amount' | 'approved_amount' | 'invoice_status' | 'payment_date'
> | null;

const dashboardCopy = {
  title: 'Dashboard',
  description: 'Aggregate performance only — individual leads and customer fields are never shown.',
  empty: 'No activity in this period yet.',
} as const;

const PATH = '/portal/dashboard';

export default async function PortalDashboardPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requirePortalPage('affiliate.dashboard.read', PATH);
  const params = await searchParams;
  const period = portalPeriod(params.period);
  const by = portalBreakdown(params.by);
  const sub = portalSubid(params.sub);
  const { profile } = ctx;
  const can = (permission: Parameters<typeof roleHasPermission>[1]) => roleHasPermission(profile.role, permission);

  const [result, links, postbacks, postbackLogs, invoices] = await Promise.all([
    getAffiliateDashboard(profile.affiliate_id, period, by === 'sub_source' ? sub : 'subid2'),
    can('affiliate.links.read') ? listAffiliateOwnLinks(profile.affiliate_id).catch(() => null) : undefined,
    can('affiliate.postbacks.read') ? listAffiliatePostbacks(profile.affiliate_id).catch(() => null) : undefined,
    can('affiliate.postbacks.read') ? listAffiliatePostbackLogs(profile.affiliate_id).catch(() => null) : undefined,
    can('affiliate.invoices.read') ? listAffiliateInvoices(profile.affiliate_id).catch(() => null) : undefined,
  ]);

  const ownLinks = links && links.ok ? links.value : null;
  const campaignNames: Record<string, string> = {};
  for (const link of ownLinks?.campaigns ?? []) campaignNames[link.campaign_id] = link.campaign_name;
  for (const link of ownLinks?.rotators ?? []) campaignNames[link.campaign_id] ??= link.campaign_name;
  if (result.ok) {
    const missing = result.value.by_campaign.map((row) => row.key).filter((key) => key && key !== 'unknown' && !campaignNames[key]);
    if (missing.length) {
      const named = await loadRecordNames([], missing);
      for (const campaign of named.campaigns) if (campaign.name) campaignNames[campaign.id] = campaign.name;
    }
  }

  const quickLinks: QuickCard<QuickLink[]> =
    links === undefined
      ? undefined
      : ownLinks
        ? { ok: true, value: dashboardCampaignLinks(ownLinks) }
        : { ok: false };

  // Counts only: postback log rows (which carry lead ids) never reach the page.
  const health: QuickCard<PostbackHealth> =
    postbacks === undefined
      ? undefined
      : postbacks && postbacks.ok
        ? { ok: true, value: postbackHealth(postbacks.value, postbackLogs && postbackLogs.ok ? postbackLogs.value : []) }
        : { ok: false };

  const invoice: QuickCard<InvoiceCard> =
    invoices === undefined ? undefined : invoices && invoices.ok ? { ok: true, value: latestInvoice(invoices.value) } : { ok: false };

  return (
    <PortalDashboardScreen
      user={ctx.user}
      company={{
        name: ctx.company.name,
        detail: ownLinks ? activeCampaignsDetail(new Set(ownLinks.campaigns.map((c) => c.campaign_id)).size, ctx.currency) : ctx.currency,
      }}
      brand={ctx.brand}
      greeting={`${greetingFor(ctx.timezone)}, ${firstName(ctx.user.name)}`}
      timezone={ctx.timezone}
      period={period}
      by={by}
      sub={sub}
      result={result}
      campaignNames={campaignNames}
      links={quickLinks}
      postbacks={health}
      invoice={invoice}
    />
  );
}

export function PortalDashboardScreen({
  user,
  company,
  brand,
  greeting,
  timezone,
  period,
  by,
  sub = 'subid2',
  result,
  campaignNames = {},
  links,
  postbacks,
  invoice,
}: {
  user: { name: string; email?: string | null };
  company: { name: string; detail?: string };
  brand?: string;
  greeting?: string;
  timezone: string;
  period: AffiliateMetricPeriod;
  by: BreakdownKind;
  sub?: AffiliateSubidField;
  result: DashboardResult;
  campaignNames?: Record<string, string>;
  links?: QuickCard<QuickLink[]>;
  postbacks?: QuickCard<PostbackHealth>;
  invoice?: QuickCard<InvoiceCard>;
}) {
  const activePeriod = result.ok ? result.value.period : period;
  const periodInfo = PORTAL_PERIODS.find((option) => option.value === activePeriod) ?? PORTAL_PERIODS[0];
  const tz = result.ok ? result.value.timezone || timezone : timezone;
  const start = result.ok ? formatDate(result.value.period_start, tz) : null;
  const end = result.ok ? formatDate(result.value.period_end, tz) : null;
  const range = start && end ? (start === end ? start : `${start} – ${end}`) : periodInfo.label;

  return (
    <PortalShell activeHref={PATH} user={user} company={company} brand={brand} greeting={greeting}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>{dashboardCopy.title}</h1>
            <p className={ui.lede}>{dashboardCopy.description}</p>
          </div>
          <div className={`${ui.headerActions} ${styles.periodBox}`}>
            <nav aria-label="Period" className={styles.periods}>
              {PORTAL_PERIODS.map((option) => (
                <a key={option.value} href={dashboardHref(option.value, by, sub)} aria-current={option.value === activePeriod ? 'page' : undefined}>
                  {option.label}
                </a>
              ))}
            </nav>
            <span className={ui.sub}>
              {range} · {tz}
              {result.ok ? ` · ${result.value.currency}` : ''}
            </span>
          </div>
        </header>

        {!result.ok ? (
          <div className={ui.errorBox} role="alert">
            <b>We couldn&apos;t load your numbers</b>
            <p>Your links and postbacks are unaffected. Try again in a moment.</p>
            <p className={ui.sub}>{result.error}</p>
            <p>
              <a href={dashboardHref(activePeriod, by, sub)} className={`${ui.btn} ${ui.btnSm}`}>
                Retry
              </a>
            </p>
          </div>
        ) : (
          <DashboardBody aggregates={result.value} periodName={periodInfo.name} by={by} sub={sub} campaignNames={campaignNames} />
        )}

        {links || postbacks || invoice ? (
          <div className={styles.quick}>
            {links ? <LinksCard card={links} /> : null}
            {postbacks ? <PostbacksCard card={postbacks} timezone={tz} /> : null}
            {invoice ? <InvoiceCardView card={invoice} timezone={tz} /> : null}
          </div>
        ) : null}
      </div>
    </PortalShell>
  );
}

const FUNNEL_COLORS: Record<string, string> = {
  sold: 'var(--p-ok)',
  accepted: 'var(--p-acc)',
  filtered: 'var(--p-bad)',
  open: 'var(--p-line-strong)',
};

function DashboardBody({
  aggregates,
  periodName,
  by,
  sub,
  campaignNames,
}: {
  aggregates: AffiliateDashboardAggregates;
  periodName: string;
  by: BreakdownKind;
  sub: AffiliateSubidField;
  campaignNames: Record<string, string>;
}) {
  const money = (value: number) => formatMoney(value, aggregates.currency);
  const acceptRate = aggregates.sent > 0 ? aggregates.accepted / aggregates.sent : null;
  const empty = isEmptyDashboard(aggregates);
  const funnel = leadFunnel(aggregates);
  const breakdown = PORTAL_BREAKDOWNS.find((option) => option.value === by) ?? PORTAL_BREAKDOWNS[0];
  const column = by === 'sub_source' ? sub : breakdown.column;
  const rows = breakdownRows(aggregates, by, campaignNames);

  const visits = aggregates.clicks ?? 0;
  const kpis = [
    { key: 'clicks', label: 'Visits', value: formatCount(visits), hint: 'Clicks on your links' },
    { key: 'sent', label: 'Sent', value: formatCount(aggregates.sent), hint: 'Leads you sent' },
    { key: 'accepted', label: 'Accepted', value: formatCount(aggregates.accepted), hint: `${formatRate(acceptRate)} of sent` },
    { key: 'sold', label: 'Sold', value: formatCount(aggregates.sold), hint: `Sell rate ${formatRate(aggregates.sell_rate)}` },
    { key: 'filtered', label: 'Filtered', value: formatCount(aggregates.filtered), hint: 'Not paid' },
  ];

  return (
    <>
      <section className={`${ui.card} ${styles.hero}`} aria-labelledby="pd-totals">
        <div className={styles.heroMain}>
          <span className={styles.heroLabel} id="pd-totals">
            Payout · {periodName}
          </span>
          <b className={styles.heroAmount}>{money(aggregates.payout)}</b>
          <span className={ui.sub}>
            {formatCount(visits)} visits · {formatCount(aggregates.sold)} sold · sell rate {formatRate(aggregates.sell_rate)}
          </span>
        </div>
        <div className={styles.kpiRow}>
          {kpis.map((kpi) => (
            <div key={kpi.key} className={styles.kpi}>
              <span>{kpi.label}</span>
              <b>{kpi.value}</b>
              <small>{kpi.hint}</small>
            </div>
          ))}
        </div>
      </section>

      {empty ? (
        <section className={ui.card}>
          <div className={ui.empty}>
            <b>{dashboardCopy.empty}</b>
            <p>Share one of your links to start sending traffic. Visits and leads show up here.</p>
            <Link href="/portal/links" className={ui.btnPrimary}>
              Get your links
            </Link>
          </div>
        </section>
      ) : (
        <>
          {aggregates.sent > 0 ? (
            <section className={ui.card} aria-labelledby="pd-funnel">
              <div className={ui.cardHead}>
                <h2 className={ui.cardTitle} id="pd-funnel">
                  Where your leads ended up
                </h2>
                <span className={ui.cardNote}>{formatCount(aggregates.sent)} sent</span>
              </div>
              <div className={styles.funnel} role="img" aria-label={funnel.map((part) => `${part.label} ${formatCount(part.value)}`).join(', ')}>
                {funnel.map((part) =>
                  part.value ? <span key={part.key} style={{ width: `${part.share * 100}%`, background: FUNNEL_COLORS[part.key] }} /> : null,
                )}
              </div>
              <ul className={styles.legend}>
                {funnel.map((part) => (
                  <li key={part.key}>
                    <span className={styles.swatch} style={{ background: FUNNEL_COLORS[part.key] }} aria-hidden="true" />
                    {part.label} <b>{formatCount(part.value)}</b>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className={ui.note}>Leads show here once they come in from your traffic.</p>
          )}

          <section className={ui.card} aria-labelledby="pd-breakdown">
            <div className={ui.cardHead}>
              <h2 className={ui.cardTitle} id="pd-breakdown">
                Breakdown
              </h2>
              <nav aria-label="Breakdown" className={`${ui.tabs} ${ui.pushRight} ${styles.breakdownTabs}`}>
                {PORTAL_BREAKDOWNS.map((option) => (
                  <a
                    key={option.value}
                    href={dashboardHref(aggregates.period, option.value, sub)}
                    className={ui.tab}
                    aria-current={option.value === by ? 'page' : undefined}
                  >
                    {option.label}
                  </a>
                ))}
              </nav>
            </div>
            {by === 'sub_source' ? (
              <nav aria-label="Group by sub ID" className={styles.subids}>
                {PORTAL_SUBIDS.map((option) => (
                  <a key={option.value} href={dashboardHref(aggregates.period, 'sub_source', option.value)} aria-current={option.value === sub ? 'true' : undefined}>
                    {option.label}
                  </a>
                ))}
              </nav>
            ) : null}
            {rows.length ? (
              <>
                <div className={`${ui.tableWrap} ${styles.tableScroll}`}>
                  <table className={`${ui.table} ${styles.board}`}>
                    <caption className="afx-visually-hidden">
                      {breakdown.label} · {periodName}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col" className={by === 'landing_page' ? styles.urlCol : styles.nameCol}>
                          {column}
                        </th>
                        <th scope="col" className={ui.num}>
                          Visits
                        </th>
                        <th scope="col" className={ui.num}>
                          Sent
                        </th>
                        <th scope="col" className={ui.num}>
                          Accepted
                        </th>
                        <th scope="col" className={ui.num}>
                          Sold
                        </th>
                        <th scope="col" className={ui.num}>
                          Filtered
                        </th>
                        <th scope="col">Sell rate</th>
                        <th scope="col" className={ui.num}>
                          Payout
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.key}>
                          <td>
                            <b className={by === 'landing_page' ? styles.urlLabel : ui.ellipsis}>{row.label}</b>
                            {row.sub ? <span className={`${ui.sub} ${ui.mono} ${by === 'landing_page' ? styles.urlLabel : ui.ellipsis}`}>{row.sub}</span> : null}
                          </td>
                          <td className={ui.num}>{formatCount(row.clicks)}</td>
                          <td className={ui.num}>{formatCount(row.sent)}</td>
                          <td className={ui.num}>{formatCount(row.accepted)}</td>
                          <td className={ui.num}>{formatCount(row.sold)}</td>
                          <td className={ui.num}>{formatCount(row.filtered)}</td>
                          <td>
                            <RateBar rate={row.sellRate} />
                          </td>
                          <td className={ui.num}>
                            <b>{money(row.payout)}</b>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className={ui.cards} aria-label={breakdown.label}>
                  {rows.map((row) => (
                    <li key={row.key} className={ui.mCard}>
                      <div className={ui.mCardTop}>
                        <span className={styles.cellStack}>
                          <b className={by === 'landing_page' ? styles.urlLabel : ui.ellipsis}>{row.label}</b>
                          {row.sub ? <span className={`${ui.sub} ${ui.mono}`}>{row.sub}</span> : null}
                        </span>
                        <span className={styles.mPayout}>{money(row.payout)}</span>
                      </div>
                      <span className={ui.sub}>
                        {formatCount(row.clicks)} visits · {formatCount(row.sent)} sent · {formatCount(row.accepted)} accepted · {formatCount(row.sold)} sold · {formatCount(row.filtered)} filtered
                      </span>
                      <RateBar rate={row.sellRate} />
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className={ui.note}>{dashboardCopy.empty}</p>
            )}
            <p className={ui.note}>Sell rate = sold ÷ accepted. Filtered leads are never paid.</p>
          </section>
        </>
      )}
    </>
  );
}

function RateBar({ rate }: { rate: number | null }) {
  return (
    <span className={styles.rate}>
      <span className={ui.bar} aria-hidden="true">
        <span style={{ width: `${Math.min(1, rate ?? 0) * 100}%` }} />
      </span>
      <b>{formatRate(rate)}</b>
    </span>
  );
}

function LinksCard({ card }: { card: NonNullable<QuickCard<QuickLink[]>> }) {
  return (
    <section className={ui.card} aria-labelledby="pd-links">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="pd-links">
          Your links
        </h2>
        <Link href="/portal/links" className={ui.cardLink}>
          All links →
        </Link>
      </div>
      {!card.ok ? (
        <p className={ui.note}>Couldn&apos;t load your links right now. Links you already shared keep working.</p>
      ) : card.value.length ? (
        <ul className={styles.linkList}>
          {card.value.map((link) => (
            <li key={link.key} className={styles.linkRow}>
              <span className={styles.cellStack}>
                <b className={ui.ellipsis}>{link.name}</b>
                <span className={`${ui.sub} ${ui.ellipsis}`}>{link.kind}</span>
                <span className={`${ui.mono} ${ui.ellipsis} ${styles.linkUrl}`}>{link.url}</span>
              </span>
              <CopyButton value={link.url} label="Copy" className={`${ui.btn} ${ui.btnSm}`} ariaLabel={`Copy link for ${link.name}`} />
            </li>
          ))}
        </ul>
      ) : (
        <p className={ui.note}>No campaigns assigned yet. Links appear here as soon as you are assigned to an active campaign.</p>
      )}
    </section>
  );
}

function PostbacksCard({ card, timezone }: { card: NonNullable<QuickCard<PostbackHealth>>; timezone: string }) {
  return (
    <section className={ui.card} aria-labelledby="pd-postbacks">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="pd-postbacks">
          Postbacks
        </h2>
        <Link href="/portal/postbacks" className={ui.cardLink}>
          Manage →
        </Link>
      </div>
      {!card.ok ? (
        <p className={ui.note}>Couldn&apos;t load postback health right now.</p>
      ) : card.value.endpoints === 0 ? (
        <p className={ui.note}>
          No postbacks set up. Add one to get conversions in your own tracker with <span className={ui.mono}>{'{click_id}'}</span>.
        </p>
      ) : (
        <>
          <p className={styles.health}>
            <b>{card.value.attempts ? formatRate(card.value.rate) : '—'}</b>
            <span className={ui.sub}>
              delivered in the last {card.value.days} days · {formatCount(card.value.active)} of {formatCount(card.value.endpoints)} endpoint
              {card.value.endpoints === 1 ? '' : 's'} active
            </span>
          </p>
          {card.value.failed > 0 ? (
            <p className={`${ui.banner} ${ui.bannerBad}`}>
              <b>
                {formatCount(card.value.failed)} failed attempt{card.value.failed === 1 ? '' : 's'}
              </b>
              <span>
                {card.value.lastFailureStatus ? `Last: HTTP ${card.value.lastFailureStatus}` : 'Last: no response'}
                {card.value.lastFailureAt ? ` on ${formatDate(card.value.lastFailureAt, timezone)}` : ''}
              </span>
            </p>
          ) : card.value.attempts === 0 ? (
            <p className={ui.note}>No deliveries in the last {card.value.days} days.</p>
          ) : null}
        </>
      )}
    </section>
  );
}

function InvoiceCardView({ card, timezone }: { card: NonNullable<QuickCard<InvoiceCard>>; timezone: string }) {
  const inv = card.ok ? card.value : null;
  const start = inv ? formatDate(inv.period_start, timezone) : null;
  const end = inv ? formatDate(inv.period_end, timezone) : null;
  return (
    <section className={ui.card} aria-labelledby="pd-invoice">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="pd-invoice">
          Latest invoice
        </h2>
        <Link href="/portal/invoices" className={ui.cardLink}>
          Invoices →
        </Link>
      </div>
      {!card.ok ? (
        <p className={ui.note}>Couldn&apos;t load your invoices right now.</p>
      ) : !inv ? (
        <p className={ui.note}>No invoices yet. They are created after each billing period.</p>
      ) : (
        <div className={styles.invoice}>
          <span className={styles.cellStack}>
            <b className={`${ui.mono} ${ui.ellipsis}`}>{inv.invoice_reference || `Invoice ${inv.id.slice(0, 8)}`}</b>
            <span className={ui.sub}>{start && end ? (start === end ? start : `${start} – ${end}`) : 'Billing period'}</span>
          </span>
          <b className={styles.invoiceAmount}>{formatMoney(inv.approved_amount ?? inv.amount, inv.currency)}</b>
          <span className={`${ui.pill} ${ui[INVOICE_STATUS_TONE[inv.invoice_status] ?? 'tone-draft']}`}>
            {INVOICE_STATUS_LABEL[inv.invoice_status] ?? inv.invoice_status}
            {inv.invoice_status === 'paid' && inv.payment_date ? ` ${formatDate(inv.payment_date, timezone) ?? ''}` : ''}
          </span>
        </div>
      )}
    </section>
  );
}
