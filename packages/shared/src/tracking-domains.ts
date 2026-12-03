/** Custom tracking domains: hostname rules, live-check results, and click-host gating. */

export const TRACKING_DOMAIN_STATUSES = ['pending_dns', 'active', 'disabled'] as const;
export type TrackingDomainStatus = (typeof TRACKING_DOMAIN_STATUSES)[number];

/** Reserved rotator slug. Hitting it proves the host reached Affluxa and does not count a click. */
export const TRACKING_PROBE_SLUG = '__affluxa_verify';

export const DOMAIN_CHECK_IDS = ['hostname', 'cname', 'txt', 'tls', 'reachable', 'click_path'] as const;
export type DomainCheckId = (typeof DOMAIN_CHECK_IDS)[number];

export type DomainCheckStatus = 'pass' | 'fail' | 'skipped';

export type DomainCheckStep = {
  id: DomainCheckId;
  label: string;
  status: DomainCheckStatus;
  detail: string;
};

export type DomainCheckReport = {
  ready: boolean;
  checked_at: string;
  steps: DomainCheckStep[];
};

const HOSTNAME_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function normalizeHost(value: string | null | undefined): string {
  if (!value) return '';
  const first = value.split(',')[0]?.trim().toLowerCase() ?? '';
  if (!first || first.startsWith('[')) return first;
  return first.replace(/:\d+$/, '').replace(/\.$/, '');
}

/** Subdomain only (`go.brand.com`). Apex names and URLs are rejected. */
export function validateTrackingHostname(value: unknown): { ok: true; hostname: string } | { ok: false; error: string } {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) return { ok: false, error: 'hostname is required.' };
  if (raw.includes('://') || raw.includes('/') || raw.includes('?') || raw.includes(' ')) {
    return { ok: false, error: 'hostname must be a domain name, without a scheme or path.' };
  }
  const hostname = normalizeHost(raw);
  if (!HOSTNAME_RE.test(hostname)) {
    return { ok: false, error: 'hostname must be a valid domain name.' };
  }
  const labels = hostname.split('.');
  if (labels.length < 3) {
    return { ok: false, error: 'Use a subdomain such as go.brand.com. Apex domains are not accepted.' };
  }
  if (hostname === 'localhost' || labels.some((label) => label === '*')) {
    return { ok: false, error: 'hostname is not allowed.' };
  }
  return { ok: true, hostname };
}

export function trackingOrigin(hostname: string): string {
  return `https://${hostname}`;
}

/** Public partner URL on the campaign domain. Empty slug means the rotator is not ready yet. */
export function campaignTrackingBase(hostname: string, rotatorSlug: string | null): string {
  const origin = trackingOrigin(hostname);
  if (!rotatorSlug) return origin;
  return `${origin}/r/${rotatorSlug}`;
}

export type DomainObservations = {
  hostnameOk: boolean;
  hostnameDetail: string;
  cnames: string[];
  txtValues: string[];
  cnameTarget: string;
  verificationToken: string;
  tls: { status: DomainCheckStatus; detail: string };
  reachable: { status: DomainCheckStatus; detail: string };
};

function normDns(value: string): string {
  return value.trim().toLowerCase().replace(/\.$/, '');
}

/** Turn live DNS/TLS observations into the checklist the admin sees. Ready requires every network check to pass. */
export function evaluateDomainChecks(obs: DomainObservations): Omit<DomainCheckReport, 'checked_at'> {
  const target = normDns(obs.cnameTarget);
  const cnames = obs.cnames.map(normDns).filter(Boolean);
  const cnameOk = Boolean(target) && cnames.includes(target);
  const token = obs.verificationToken.trim();
  const txtOk = Boolean(token) && obs.txtValues.some((value) => value.includes(token));
  const clickOk = obs.hostnameOk;

  const steps: DomainCheckStep[] = [
    {
      id: 'hostname',
      label: 'Hostname',
      status: obs.hostnameOk ? 'pass' : 'fail',
      detail: obs.hostnameDetail,
    },
    {
      id: 'cname',
      label: 'CNAME',
      status: cnameOk ? 'pass' : 'fail',
      detail: cnameOk
        ? `CNAME points at ${target}.`
        : `Expected CNAME ${target || '(not set)'}. DNS returned ${cnames.length ? cnames.join(', ') : 'no CNAME'}.`,
    },
    {
      id: 'txt',
      label: 'TXT',
      status: txtOk ? 'pass' : 'fail',
      detail: txtOk ? 'Verification token is present.' : 'Verification token was not found in TXT records.',
    },
    { id: 'tls', label: 'TLS', status: obs.tls.status, detail: obs.tls.detail },
    { id: 'reachable', label: 'Reachable', status: obs.reachable.status, detail: obs.reachable.detail },
    {
      id: 'click_path',
      label: 'Click path',
      status: clickOk ? 'pass' : 'fail',
      detail: clickOk
        ? 'Clicks are accepted on /r and this check does not count as traffic.'
        : 'Click path cannot be confirmed until the hostname is valid.',
    },
  ];

  const ready = steps.every((step) => step.status === 'pass');
  return { ready, steps };
}

export type CampaignDomainBinding = {
  id: string;
  hostname: string;
  status: TrackingDomainStatus;
} | null;

export type ClickHostDecision =
  | { ok: true; tracking_domain_id: string | null; hostname: string | null }
  | { ok: false; error: string };

/**
 * A campaign with an assigned domain accepts clicks only on that host while the domain is active.
 * Campaigns without a domain keep the existing app-host rotator behavior.
 */
export function decideClickHost(input: {
  requestHost: string | null | undefined;
  appHosts: readonly string[];
  campaignDomain: CampaignDomainBinding;
}): ClickHostDecision {
  if (!input.campaignDomain || input.campaignDomain.status === 'pending_dns') {
    return { ok: true, tracking_domain_id: null, hostname: null };
  }
  const domain = input.campaignDomain;
  if (domain.status === 'disabled') {
    return { ok: false, error: 'Tracking domain is disabled.' };
  }
  const host = normalizeHost(input.requestHost);
  const apps = new Set(input.appHosts.map((item) => normalizeHost(item)).filter(Boolean));
  if (!host || apps.has(host) || host !== domain.hostname) {
    return { ok: false, error: 'Tracking link must be opened on the campaign domain.' };
  }
  return { ok: true, tracking_domain_id: domain.id, hostname: domain.hostname };
}

/** Custom tracking hosts only serve the public click route. The admin app stays on its own host. */
export function trackingHostGate(input: {
  host: string | null | undefined;
  pathname: string;
  appHosts: readonly string[];
}): 'app' | 'allow' | 'deny' {
  const host = normalizeHost(input.host);
  if (!host || host === 'localhost' || host === '127.0.0.1') return 'app';
  const apps = new Set(input.appHosts.map((item) => normalizeHost(item)).filter(Boolean));
  if (apps.has(host)) return 'app';
  if (input.pathname === '/r' || input.pathname.startsWith('/r/')) return 'allow';
  return 'deny';
}

export function appHostsFromEnv(env: Record<string, string | undefined>): string[] {
  const hosts: string[] = [];
  for (const key of ['AFFLUXA_PUBLIC_APP_URL', 'NEXT_PUBLIC_APP_URL']) {
    const raw = env[key]?.trim();
    if (!raw) continue;
    try {
      hosts.push(new URL(raw).hostname);
    } catch {
      // ignore unset or relative values
    }
  }
  return hosts;
}

export function trackingCnameTarget(env: Record<string, string | undefined>): string {
  const explicit = env.AFFLUXA_TRACKING_CNAME_TARGET?.trim().toLowerCase().replace(/\.$/, '');
  if (explicit) return explicit;
  const hosts = appHostsFromEnv(env);
  return hosts[0] || 'track.affluxa.app';
}

export type DomainClickRow = {
  tracking_domain_id: string | null;
  tracking_hostname: string | null;
  affiliate_id: string | null;
  campaign_id: string | null;
};

export type DomainClickBreakdown = {
  tracking_domain_id: string;
  hostname: string;
  clicks: number;
  affiliates: number;
  campaigns: number;
};

export function summarizeDomainClicks(rows: readonly DomainClickRow[]): DomainClickBreakdown[] {
  const byDomain = new Map<string, { hostname: string; clicks: number; affiliates: Set<string>; campaigns: Set<string> }>();
  for (const row of rows) {
    if (!row.tracking_domain_id) continue;
    const current = byDomain.get(row.tracking_domain_id) ?? {
      hostname: row.tracking_hostname || row.tracking_domain_id,
      clicks: 0,
      affiliates: new Set<string>(),
      campaigns: new Set<string>(),
    };
    current.clicks += 1;
    if (row.tracking_hostname) current.hostname = row.tracking_hostname;
    if (row.affiliate_id) current.affiliates.add(row.affiliate_id);
    if (row.campaign_id) current.campaigns.add(row.campaign_id);
    byDomain.set(row.tracking_domain_id, current);
  }
  return [...byDomain.entries()]
    .map(([tracking_domain_id, value]) => ({
      tracking_domain_id,
      hostname: value.hostname,
      clicks: value.clicks,
      affiliates: value.affiliates.size,
      campaigns: value.campaigns.size,
    }))
    .sort((a, b) => b.clicks - a.clicks || a.hostname.localeCompare(b.hostname));
}

export function summarizeAffiliateClicks(
  rows: readonly DomainClickRow[],
  affiliateId: string,
): { campaign_id: string; clicks: number }[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.affiliate_id !== affiliateId || !row.campaign_id) continue;
    counts.set(row.campaign_id, (counts.get(row.campaign_id) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([campaign_id, clicks]) => ({ campaign_id, clicks }))
    .sort((a, b) => b.clicks - a.clicks);
}
