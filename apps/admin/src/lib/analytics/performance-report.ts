/**
 * Performance breakdowns for the reports screen.
 * Visits are rotator clicks. Sent, accepted, filtered, sold and payout
 * come from lead projections in the same range.
 */

import { stripLandingUrl } from '@affluxa/shared';

export { stripLandingUrl };

export const PERFORMANCE_BREAKDOWNS = ['campaign', 'affiliate', 'rotator', 'subid', 'lp_url'] as const;
export type PerformanceBreakdown = (typeof PERFORMANCE_BREAKDOWNS)[number];

export type PerformanceMetrics = {
  /** Rotator clicks. Shown as visits. */
  clicks: number;
  /** Every lead in the range. Shown as total sent. */
  leads: number;
  /** Status accepted or sold. */
  accepted: number;
  /** Every lead that is not accepted and not sold. */
  filtered: number;
  /** Status sold. */
  sold: number;
  payout: number;
  /** filter_reason counts for leads in `filtered`. Blank reasons use NO_FILTER_REASON. */
  reasons: Record<string, number>;
};

export const NO_FILTER_REASON = 'No reason recorded';

export type PerformanceChild = {
  key: string;
  label: string;
  metrics: PerformanceMetrics;
};

export type PerformanceGroup = {
  key: string;
  label: string;
  /** Manager company, shown under the affiliate name for an admin. */
  detail?: string;
  metrics: PerformanceMetrics;
  children: PerformanceChild[];
};

export const SUBID_FIELDS = ['subid1', 'subid2', 'subid3'] as const;
export type SubidField = (typeof SUBID_FIELDS)[number];

export type PerformanceClick = {
  click_id: string;
  campaign_id: string | null;
  affiliate_id: string | null;
  rotator_id: string | null;
  destination_id: string | null;
  /** Landing page recorded on the rotator click. */
  landing_page_id: string | null;
  /** Redirect the click actually sent, query string included. */
  redirect_url: string | null;
  subid1: string | null;
  subid2: string | null;
  subid3: string | null;
  created_at: string;
};

export type PerformanceLead = {
  campaign_id: string | null;
  affiliate_id: string | null;
  rotator_id: string | null;
  destination_id: string | null;
  subid1: string | null;
  subid2: string | null;
  subid3: string | null;
  click_id: string | null;
  /** Tracking `landing_page_id`, a uuid or the page's public code. */
  landing_page_id: string | null;
  /** Raw lead field `lp_url`, query string included. */
  lp_url: string | null;
  status: string;
  payout: number | null;
  /** Current reason on the lead row. Null when the database stored none. */
  filter_reason: string | null;
  occurred_at: string;
};

export type PerformanceNames = {
  campaigns: Map<string, string>;
  affiliates: Map<string, string>;
  rotators: Map<string, string>;
  destinations: Map<string, string>;
};

const EMPTY_NAMES: PerformanceNames = {
  campaigns: new Map(),
  affiliates: new Map(),
  rotators: new Map(),
  destinations: new Map(),
};

export function isPerformanceBreakdown(value: string | null | undefined): value is PerformanceBreakdown {
  return !!value && (PERFORMANCE_BREAKDOWNS as readonly string[]).includes(value);
}

export function isSubidField(value: string | null | undefined): value is SubidField {
  return !!value && (SUBID_FIELDS as readonly string[]).includes(value);
}

const PUBLIC_CODE = /^[1-9][0-9]{8}$/;

/** "Roof rotator (482910337)" when the record has a 9-digit public code. */
export function entityLabel(name: string, code: string | null | undefined): string {
  const label = name.trim();
  const digits = (code ?? '').trim();
  const publicCode = PUBLIC_CODE.test(digits) ? digits : '';
  if (label && publicCode) return `${label} (${publicCode})`;
  return label || publicCode;
}

/** Internal ids plus the public code each one is known by. */
export type EntityIndex = {
  ids: Set<string>;
  codes: Map<string, string>;
};

export function indexEntities(rows: readonly { id: string; code?: string | null }[]): EntityIndex {
  const ids = new Set<string>();
  const codes = new Map<string, string>();
  for (const row of rows) {
    const id = row.id.trim();
    if (!id) continue;
    ids.add(id);
    const code = (row.code ?? '').trim();
    if (PUBLIC_CODE.test(code) && !codes.has(code)) codes.set(code, id);
  }
  return { ids, codes };
}

/** Turn a public code into the internal id when the catalog knows that code. */
export function resolveEntityId(raw: string | null | undefined, index?: EntityIndex): string | null {
  const value = raw?.trim() ?? '';
  if (!value) return null;
  if (!index) return value;
  if (index.ids.has(value)) return value;
  return index.codes.get(value) ?? value;
}

/** Ids plus their public codes, so a lead stored with the code still matches the record. */
export function entityLookupKeys(ids: readonly string[], index: EntityIndex): string[] {
  const keys = new Set<string>();
  for (const id of ids) {
    const raw = id.trim();
    if (!raw) continue;
    keys.add(raw);
    const resolved = resolveEntityId(raw, index);
    if (resolved) keys.add(resolved);
    for (const [code, codeId] of index.codes) {
      if (codeId === raw || codeId === resolved) keys.add(code);
    }
  }
  return [...keys];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Rows an employee may see for the host they signed in on.
 * `allowedCampaignIds` is null for admin and super admin. A row with no campaign stays,
 * because it is not a campaign from another host. A row whose campaign is outside the set is left out.
 */
export function performanceRowsOnHost<T extends { campaign_id: string | null }>(
  rows: readonly T[],
  allowedCampaignIds: ReadonlySet<string> | null,
): T[] {
  if (!allowedCampaignIds) return [...rows];
  return rows.filter((row) => {
    const campaignId = row.campaign_id?.trim() ?? '';
    return !campaignId || allowedCampaignIds.has(campaignId);
  });
}

/**
 * Ids that can go in a `uuid` column filter.
 * `entityLookupKeys` also returns 9-digit public codes. Those codes match rows held in memory,
 * but `leads.affiliate_id` and `rotator_clicks.affiliate_id` are uuid columns. One code in the
 * list makes Postgres reject the whole query, and the report then comes back empty.
 */
export function databaseEntityIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    const value = id.trim();
    if (!UUID_RE.test(value) || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

export type PerformanceIndexes = {
  campaigns: EntityIndex;
  affiliates: EntityIndex;
  rotators: EntityIndex;
  destinations: EntityIndex;
  /** Present when the catalog loaded landing pages. Codes on leads resolve to those ids. */
  landingPages?: EntityIndex;
};

/** How a click or lead finds the landing page URL shown on the Landing URL breakdown. */
export type LandingLookup = {
  /** Destination id -> landing page id. */
  destinationPages: ReadonlyMap<string, string>;
  /** Landing page id -> destination URL with the query string removed. */
  pageUrls: ReadonlyMap<string, string>;
  /** That same URL -> landing page id. */
  urlPages: ReadonlyMap<string, string>;
};

/**
 * Clicks keep the internal rotator and destination ids. Leads often come back with the
 * 9-digit public code in tracking, so map that code (or the matching click) onto the same id.
 */
export function alignPerformanceRows(
  clicks: readonly PerformanceClick[],
  leads: readonly PerformanceLead[],
  indexes: PerformanceIndexes,
): { clicks: PerformanceClick[]; leads: PerformanceLead[] } {
  const alignedClicks = clicks.map((click) => ({
    ...click,
    campaign_id: resolveEntityId(click.campaign_id, indexes.campaigns),
    affiliate_id: resolveEntityId(click.affiliate_id, indexes.affiliates),
    rotator_id: resolveEntityId(click.rotator_id, indexes.rotators),
    destination_id: resolveEntityId(click.destination_id, indexes.destinations),
    landing_page_id: resolveEntityId(click.landing_page_id, indexes.landingPages),
  }));
  const byClick = new Map(alignedClicks.map((click) => [click.click_id, click]));
  const alignedLeads = leads.map((lead) => {
    const click = lead.click_id ? byClick.get(lead.click_id) : undefined;
    return {
      ...lead,
      campaign_id: resolveEntityId(lead.campaign_id ?? click?.campaign_id ?? null, indexes.campaigns),
      affiliate_id: resolveEntityId(lead.affiliate_id ?? click?.affiliate_id ?? null, indexes.affiliates),
      rotator_id: click?.rotator_id ? click.rotator_id : resolveEntityId(lead.rotator_id, indexes.rotators),
      destination_id: click?.destination_id ? click.destination_id : resolveEntityId(lead.destination_id, indexes.destinations),
      landing_page_id: click?.landing_page_id ? click.landing_page_id : resolveEntityId(lead.landing_page_id, indexes.landingPages),
      subid1: lead.subid1 ?? click?.subid1 ?? null,
      subid2: lead.subid2 ?? click?.subid2 ?? null,
      subid3: lead.subid3 ?? click?.subid3 ?? null,
    };
  });
  return { clicks: alignedClicks, leads: alignedLeads };
}

export type PerformanceSelection = {
  campaignId?: string | null;
  affiliateId?: string | null;
  destinationId?: string | null;
  /** When set, rows for any other affiliate are left out (an employee's assigned partners). */
  allowedAffiliateIds?: ReadonlySet<string> | null;
};

export function rowMatchesPerformanceSelection(
  row: { campaign_id: string | null; affiliate_id: string | null; destination_id: string | null },
  selection: PerformanceSelection,
): boolean {
  const campaignId = selection.campaignId?.trim() || '';
  const affiliateId = selection.affiliateId?.trim() || '';
  const destinationId = selection.destinationId?.trim() || '';
  if (selection.allowedAffiliateIds && (!row.affiliate_id || !selection.allowedAffiliateIds.has(row.affiliate_id))) return false;
  if (campaignId && row.campaign_id !== campaignId) return false;
  if (affiliateId && row.affiliate_id !== affiliateId) return false;
  if (destinationId && row.destination_id !== destinationId) return false;
  return true;
}

export type PerformanceFilterOptions = {
  campaigns: Array<{ id: string; label: string }>;
  affiliates: Array<{ id: string; label: string }>;
  rotators: Array<{ id: string; label: string; destinations: Array<{ id: string; label: string }> }>;
  /** Distinct manager company names. Empty unless the viewer is an admin. */
  companies: string[];
};

/** Affiliate ids whose manager company equals `company`. Null when no company was requested. */
export function affiliateIdsForCompany(
  company: string | null | undefined,
  companies: ReadonlyMap<string, string>,
): Set<string> | null {
  const name = company?.trim() ?? '';
  if (!name) return null;
  const ids = new Set<string>();
  for (const [id, label] of companies) {
    if (label.trim() === name) ids.add(id);
  }
  return ids;
}

/** Sorted company names for the admin filter. */
export function companyFilterOptions(companies: ReadonlyMap<string, string>): string[] {
  return [...new Set([...companies.values()].map((name) => name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/** Attach the manager company under each affiliate row. Other breakdowns are unchanged. */
export function withAffiliateCompanies(
  groups: readonly PerformanceGroup[],
  companies: ReadonlyMap<string, string>,
): PerformanceGroup[] {
  return groups.map((group) => {
    const detail = companies.get(group.key)?.trim() ?? '';
    if (!detail) return group;
    return { ...group, detail };
  });
}

export function rotatorFilterOptions(
  rotators: readonly { id: string; label: string }[],
  destinations: readonly { id: string; label: string; rotatorId: string | null }[],
): PerformanceFilterOptions['rotators'] {
  const byRotator = new Map<string, Array<{ id: string; label: string }>>();
  for (const destination of destinations) {
    if (!destination.rotatorId) continue;
    const list = byRotator.get(destination.rotatorId) ?? [];
    list.push({ id: destination.id, label: destination.label });
    byRotator.set(destination.rotatorId, list);
  }
  return rotators
    .map((rotator) => ({
      id: rotator.id,
      label: rotator.label,
      destinations: (byRotator.get(rotator.id) ?? []).sort((a, b) => a.label.localeCompare(b.label)),
    }))
    .filter((rotator) => rotator.destinations.length > 0)
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function emptyMetrics(): PerformanceMetrics {
  return { clicks: 0, leads: 0, accepted: 0, filtered: 0, sold: 0, payout: 0, reasons: {} };
}

export function sumMetrics(rows: readonly PerformanceMetrics[]): PerformanceMetrics {
  const total = emptyMetrics();
  for (const row of rows) {
    total.clicks += row.clicks;
    total.leads += row.leads;
    total.accepted += row.accepted;
    total.filtered += row.filtered;
    total.sold += row.sold;
    total.payout = roundMoney(total.payout + row.payout);
    for (const [reason, count] of Object.entries(row.reasons ?? {})) {
      if (!count) continue;
      total.reasons[reason] = (total.reasons[reason] ?? 0) + count;
    }
  }
  return total;
}

/** Sold divided by total sent. Null when nothing was sent. */
export function sellRate(metrics: Pick<PerformanceMetrics, 'sold' | 'leads'>): number | null {
  if (metrics.leads <= 0) return null;
  return metrics.sold / metrics.leads;
}

export function reasonRows(reasons: Readonly<Record<string, number>> | null | undefined): Array<{ reason: string; count: number }> {
  return Object.entries(reasons ?? {})
    .filter(([, count]) => count > 0)
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

export type PerformanceDay = {
  /** Calendar date in the reporting timezone, `YYYY-MM-DD`. */
  date: string;
  label: string;
  metrics: PerformanceMetrics;
};

export type PerformanceMonth = {
  label: string;
  days: PerformanceDay[];
  totals: PerformanceMetrics;
  truncated: boolean;
};

/** Year and month (1–12) of `now` in `timeZone`. */
export function calendarMonthInZone(now: Date, timeZone: string): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit' }).formatToParts(now);
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const year = read('year');
  const month = read('month');
  if (!year || !month) return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
  return { year, month };
}

/** Every calendar day of the month that contains `now`, in the reporting timezone. */
export function monthCalendar(now: Date, timeZone: string): { label: string; days: Array<{ date: string; label: string }> } {
  const { year, month } = calendarMonthInZone(now, timeZone);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days = [];
  for (let day = 1; day <= last; day += 1) {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    days.push({ date, label: `${day} ${MONTHS_SHORT[month - 1]}` });
  }
  return { label: `${MONTHS_LONG[month - 1]} ${year}`, days };
}

export function emptyMonthPerformance(now: Date, timeZone: string, truncated = false): PerformanceMonth {
  const calendar = monthCalendar(now, timeZone);
  return {
    label: calendar.label,
    days: calendar.days.map((day) => ({ ...day, metrics: emptyMetrics() })),
    totals: emptyMetrics(),
    truncated,
  };
}

/** `YYYY-MM-DD` for an instant in `timeZone`. */
export function calendarDateInZone(iso: string, timeZone: string): string {
  return dateTimeLocalInZone(iso, timeZone).slice(0, 10);
}

/**
 * One row per day of the current month. Clicks use created_at. Leads use occurred_at.
 * Days with no activity stay in the list at zero.
 */
export function aggregatePerformanceByDate(input: {
  clicks: readonly PerformanceClick[];
  leads: readonly PerformanceLead[];
  now: Date;
  timeZone: string;
  truncated?: boolean;
}): PerformanceMonth {
  const month = emptyMonthPerformance(input.now, input.timeZone, input.truncated ?? false);
  const byDate = new Map(month.days.map((day) => [day.date, day.metrics]));
  for (const click of input.clicks) {
    const metrics = byDate.get(calendarDateInZone(click.created_at, input.timeZone));
    if (metrics) metrics.clicks += 1;
  }
  for (const lead of input.leads) {
    const metrics = byDate.get(calendarDateInZone(lead.occurred_at, input.timeZone));
    if (metrics) applyLead(metrics, lead);
  }
  month.totals = sumMetrics(month.days.map((day) => day.metrics));
  return month;
}

/** `YYYY-MM-DDTHH:mm` wall time in `timeZone`, the shape the from/to pickers post. */
export function dateTimeLocalInZone(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(date);
    const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '00';
    const hour = read('hour') === '24' ? '00' : read('hour');
    return `${read('year')}-${read('month')}-${read('day')}T${hour}:${read('minute')}`;
  } catch {
    return iso.slice(0, 16);
  }
}

export function aggregatePerformance(input: {
  breakdown: PerformanceBreakdown;
  clicks: readonly PerformanceClick[];
  leads: readonly PerformanceLead[];
  names?: PerformanceNames;
  /** Landing page URLs and the destination links that find them. */
  landing?: LandingLookup;
  /** Which lead/click subid groups the Subid breakdown. Defaults to subid2. */
  subidField?: SubidField;
}): { groups: PerformanceGroup[]; totals: PerformanceMetrics } {
  const names = input.names ?? EMPTY_NAMES;
  const subidField = input.subidField ?? 'subid2';
  const groups = new Map<string, GroupBucket>();

  if (input.breakdown === 'lp_url') {
    aggregateLanding(groups, input.clicks, input.leads, input.landing ?? EMPTY_LANDING);
  } else {
    for (const click of input.clicks) addClick(groups, input.breakdown, click, names, subidField);
    for (const lead of input.leads) addLead(groups, input.breakdown, lead, names, subidField);
  }

  const rows = [...groups.values()]
    .map((bucket) => ({
      key: bucket.key,
      label: bucket.label,
      metrics: bucket.metrics,
      children: [...bucket.children.values()]
        .map((child) => ({ key: child.key, label: child.label, metrics: child.metrics }))
        .sort(byVolume),
    }))
    .sort(byVolume);

  return { groups: rows, totals: sumMetrics(rows.map((row) => row.metrics)) };
}

/**
 * Keep groups whose name matches. A rotator stays when its name matches (with every
 * destination) or when a destination name matches (only those destinations, and the
 * rotator totals follow the destinations still on screen).
 */
export function filterPerformanceGroups(groups: readonly PerformanceGroup[], q: string | undefined): PerformanceGroup[] {
  const needle = (q ?? '').trim().toLowerCase();
  if (!needle) return [...groups];
  const matched: PerformanceGroup[] = [];
  for (const group of groups) {
    if (group.label.toLowerCase().includes(needle) || (group.detail ?? '').toLowerCase().includes(needle)) {
      matched.push(group);
      continue;
    }
    const children = group.children.filter((child) => child.label.toLowerCase().includes(needle));
    if (!children.length) continue;
    matched.push({
      ...group,
      children,
      metrics: sumMetrics(children.map((child) => child.metrics)),
    });
  }
  return matched.sort(byVolume);
}

type ChildBucket = { key: string; label: string; metrics: PerformanceMetrics };
type GroupBucket = { key: string; label: string; metrics: PerformanceMetrics; children: Map<string, ChildBucket> };

function bucket(groups: Map<string, GroupBucket>, key: string, label: string): GroupBucket {
  let row = groups.get(key);
  if (!row) {
    row = { key, label, metrics: emptyMetrics(), children: new Map() };
    groups.set(key, row);
  }
  return row;
}

function childBucket(group: GroupBucket, key: string, label: string): ChildBucket {
  let row = group.children.get(key);
  if (!row) {
    row = { key, label, metrics: emptyMetrics() };
    group.children.set(key, row);
  }
  return row;
}

function addClick(
  groups: Map<string, GroupBucket>,
  breakdown: Exclude<PerformanceBreakdown, 'lp_url'>,
  click: PerformanceClick,
  names: PerformanceNames,
  subidField: SubidField,
): void {
  if (breakdown === 'rotator') {
    const group = bucket(groups, click.rotator_id || '', nameOf(names.rotators, click.rotator_id, 'Unassigned'));
    group.metrics.clicks += 1;
    const child = childBucket(group, click.destination_id || '', nameOf(names.destinations, click.destination_id, '—'));
    child.metrics.clicks += 1;
    return;
  }
  const placed = place(breakdown, click, names, subidField);
  bucket(groups, placed.key, placed.label).metrics.clicks += 1;
}

function addLead(
  groups: Map<string, GroupBucket>,
  breakdown: Exclude<PerformanceBreakdown, 'lp_url'>,
  lead: PerformanceLead,
  names: PerformanceNames,
  subidField: SubidField,
): void {
  if (breakdown === 'rotator') {
    const group = bucket(groups, lead.rotator_id || '', nameOf(names.rotators, lead.rotator_id, 'Unassigned'));
    applyLead(group.metrics, lead);
    const child = childBucket(group, lead.destination_id || '', nameOf(names.destinations, lead.destination_id, '—'));
    applyLead(child.metrics, lead);
    return;
  }
  const placed = place(breakdown, lead, names, subidField);
  applyLead(bucket(groups, placed.key, placed.label).metrics, lead);
}

const EMPTY_LANDING: LandingLookup = {
  destinationPages: new Map(),
  pageUrls: new Map(),
  urlPages: new Map(),
};

type LandingHit = { pageId: string; url: string };

function mergeLanding(a: LandingHit, b: LandingHit): LandingHit {
  return { pageId: a.pageId || b.pageId, url: a.url || b.url };
}

/** A landing address. A page label such as "Roof page" is not an address. */
function usableLandingUrl(raw: string | null | undefined): string {
  const stripped = raw ? stripLandingUrl(raw) : '';
  if (!stripped) return '';
  if (/^https?:\/\//i.test(stripped) || stripped.startsWith('/') || stripped.includes('#/')) return stripped;
  return '';
}

function clickLanding(click: PerformanceClick, landing: LandingLookup): LandingHit {
  const fromDestination = click.destination_id ? landing.destinationPages.get(click.destination_id) ?? '' : '';
  let pageId = (click.landing_page_id || fromDestination).trim();
  const fromRedirect = usableLandingUrl(click.redirect_url);
  const fromPage = pageId ? usableLandingUrl(landing.pageUrls.get(pageId)) : '';
  const url = fromRedirect || fromPage;
  if (!pageId && url) pageId = landing.urlPages.get(url) ?? '';
  return { pageId, url };
}

function leadLanding(lead: PerformanceLead, landing: LandingLookup): LandingHit {
  const fromField = usableLandingUrl(lead.lp_url);
  let pageId = (lead.landing_page_id ?? '').trim();
  if (!pageId && fromField) pageId = landing.urlPages.get(fromField) ?? '';
  const pageUrl = pageId ? usableLandingUrl(landing.pageUrls.get(pageId)) : '';
  return { pageId, url: pageUrl || fromField };
}

/** Rows group by the stripped landing URL. The page id is only a fallback when that URL is unknown. */
function landingKey(hit: LandingHit): string {
  if (hit.url) return `url:${hit.url}`;
  if (hit.pageId) return `page:${hit.pageId}`;
  return '';
}

function landingLabel(hit: LandingHit): string {
  return hit.url || '—';
}

function aggregateLanding(
  groups: Map<string, GroupBucket>,
  clicks: readonly PerformanceClick[],
  leads: readonly PerformanceLead[],
  landing: LandingLookup,
): void {
  const byClick = new Map<string, LandingHit>();
  for (const click of clicks) {
    if (!click.click_id) continue;
    byClick.set(click.click_id, clickLanding(click, landing));
  }
  for (const lead of leads) {
    if (!lead.click_id) continue;
    const previous = byClick.get(lead.click_id) ?? { pageId: '', url: '' };
    byClick.set(lead.click_id, mergeLanding(previous, leadLanding(lead, landing)));
  }
  const place = (hit: LandingHit) => {
    const key = landingKey(hit);
    return bucket(groups, key, landingLabel(hit));
  };
  for (const lead of leads) {
    const hit = lead.click_id ? byClick.get(lead.click_id) ?? leadLanding(lead, landing) : leadLanding(lead, landing);
    applyLead(place(hit).metrics, lead);
  }
  for (const click of clicks) {
    const hit = (click.click_id ? byClick.get(click.click_id) : undefined) ?? clickLanding(click, landing);
    place(hit).metrics.clicks += 1;
  }
}

function place(
  breakdown: 'campaign' | 'affiliate' | 'subid',
  row: { campaign_id: string | null; affiliate_id: string | null } & Record<SubidField, string | null>,
  names: PerformanceNames,
  subidField: SubidField,
): { key: string; label: string } {
  if (breakdown === 'campaign') return { key: row.campaign_id || '', label: nameOf(names.campaigns, row.campaign_id, 'Unassigned') };
  if (breakdown === 'affiliate') return { key: row.affiliate_id || '', label: nameOf(names.affiliates, row.affiliate_id, 'Unassigned') };
  const subid = row[subidField]?.trim() || '';
  return { key: subid, label: subid || '—' };
}

function applyLead(metrics: PerformanceMetrics, lead: PerformanceLead): void {
  metrics.leads += 1;
  if (lead.status === 'accepted' || lead.status === 'sold') {
    metrics.accepted += 1;
    if (lead.status === 'sold') metrics.sold += 1;
  } else {
    metrics.filtered += 1;
    const reason = lead.filter_reason?.trim() || NO_FILTER_REASON;
    metrics.reasons[reason] = (metrics.reasons[reason] ?? 0) + 1;
  }
  if (lead.payout != null && Number.isFinite(lead.payout)) metrics.payout = roundMoney(metrics.payout + lead.payout);
}

function nameOf(names: ReadonlyMap<string, string>, id: string | null | undefined, missing: string): string {
  if (!id) return missing;
  const named = names.get(id);
  if (named && named.trim()) return named.trim();
  return id.length > 12 ? `${id.slice(0, 8)}…` : id;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function byVolume(a: { label: string; metrics: PerformanceMetrics }, b: { label: string; metrics: PerformanceMetrics }): number {
  return (
    b.metrics.clicks - a.metrics.clicks ||
    b.metrics.leads - a.metrics.leads ||
    b.metrics.payout - a.metrics.payout ||
    a.label.localeCompare(b.label)
  );
}
