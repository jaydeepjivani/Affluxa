/**
 * Performance breakdowns for the reports screen.
 * Clicks come from rotator redirects. Leads, accepted, failed (filtered),
 * rejected and payout come from lead projections in the same range.
 */

export const PERFORMANCE_BREAKDOWNS = ['campaign', 'affiliate', 'rotator', 'subid', 'lp_url'] as const;
export type PerformanceBreakdown = (typeof PERFORMANCE_BREAKDOWNS)[number];

export type PerformanceMetrics = {
  clicks: number;
  leads: number;
  accepted: number;
  failed: number;
  rejected: number;
  payout: number;
};

export type PerformanceChild = {
  key: string;
  label: string;
  metrics: PerformanceMetrics;
};

export type PerformanceGroup = {
  key: string;
  label: string;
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
  /** Raw lead field `lp_url`, query string included. */
  lp_url: string | null;
  status: string;
  payout: number | null;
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

export function emptyMetrics(): PerformanceMetrics {
  return { clicks: 0, leads: 0, accepted: 0, failed: 0, rejected: 0, payout: 0 };
}

export function sumMetrics(rows: readonly PerformanceMetrics[]): PerformanceMetrics {
  const total = emptyMetrics();
  for (const row of rows) {
    total.clicks += row.clicks;
    total.leads += row.leads;
    total.accepted += row.accepted;
    total.failed += row.failed;
    total.rejected += row.rejected;
    total.payout = roundMoney(total.payout + row.payout);
  }
  return total;
}

/** Drop query parameters. Keep a `/#/` path when the link uses one. */
export function stripLandingUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const hashAt = trimmed.indexOf('#');
  const beforeHash = hashAt === -1 ? trimmed : trimmed.slice(0, hashAt);
  const hash = hashAt === -1 ? '' : trimmed.slice(hashAt);
  const base = stripQueryPart(beforeHash);
  if (!hash.startsWith('#/')) return base;
  return `${base}${stripQueryPart(hash)}`;
}

function stripQueryPart(value: string): string {
  const cut = value.split('?')[0] ?? value;
  if (/^https?:\/\//i.test(cut)) {
    try {
      const url = new URL(cut);
      return `${url.origin}${url.pathname}`;
    } catch {
      return cut;
    }
  }
  return cut;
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
  /** Which lead/click subid groups the Subid breakdown. Defaults to subid2. */
  subidField?: SubidField;
}): { groups: PerformanceGroup[]; totals: PerformanceMetrics } {
  const names = input.names ?? EMPTY_NAMES;
  const subidField = input.subidField ?? 'subid2';
  const groups = new Map<string, GroupBucket>();

  if (input.breakdown === 'lp_url') {
    aggregateLanding(groups, input.clicks, input.leads);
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
    if (group.label.toLowerCase().includes(needle)) {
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

function aggregateLanding(groups: Map<string, GroupBucket>, clicks: readonly PerformanceClick[], leads: readonly PerformanceLead[]): void {
  const urlByClick = new Map<string, string>();
  for (const lead of leads) {
    const key = lead.lp_url ? stripLandingUrl(lead.lp_url) : '';
    const group = bucket(groups, key, key || '—');
    applyLead(group.metrics, lead);
    if (lead.click_id && key && !urlByClick.has(lead.click_id)) urlByClick.set(lead.click_id, key);
  }
  for (const click of clicks) {
    const key = urlByClick.get(click.click_id) ?? '';
    bucket(groups, key, key || '—').metrics.clicks += 1;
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
  if (lead.status === 'accepted' || lead.status === 'sold') metrics.accepted += 1;
  else if (lead.status === 'rejected') metrics.rejected += 1;
  else if (lead.status === 'filtered' || lead.status === 'failed') metrics.failed += 1;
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
