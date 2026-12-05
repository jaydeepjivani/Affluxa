/**
 * Edge-safe host checks. This file must not import other modules.
 * Middleware loads it by path so the edge bundle does not include the shared barrel
 * or Node built-ins such as node:crypto.
 */

export function normalizeHost(value: string | null | undefined): string {
  if (!value) return '';
  const first = value.split(',')[0]?.trim().toLowerCase() ?? '';
  if (!first || first.startsWith('[')) return first;
  return first.replace(/:\d+$/, '').replace(/\.$/, '');
}

function pushHost(hosts: string[], raw: string | undefined): void {
  const value = raw?.trim();
  if (!value) return;
  try {
    hosts.push(new URL(value.includes('://') ? value : `https://${value}`).hostname);
  } catch {
    // ignore unset or relative values
  }
}

export function appHostsFromEnv(env: Record<string, string | undefined>): string[] {
  const hosts: string[] = [];
  for (const key of ['AFFLUXA_PUBLIC_APP_URL', 'NEXT_PUBLIC_APP_URL']) {
    pushHost(hosts, env[key]);
  }
  for (const key of ['VERCEL_URL', 'VERCEL_BRANCH_URL', 'VERCEL_PROJECT_PRODUCTION_URL']) {
    pushHost(hosts, env[key]);
  }
  return hosts;
}

/** The generic CNAME value Vercel documents. A project may instead show a unique host such as 9ba22cac1a51d152.vercel-dns-016.com. */
export const VERCEL_ASSIGNED_CNAME = 'cname.vercel-dns.com';

/** True for cname.vercel-dns.com and for a project-specific *.vercel-dns-NNN.com target. */
export function isVercelAssignedCname(value: string | null | undefined): boolean {
  const host = usableCnameTarget(value);
  return host === VERCEL_ASSIGNED_CNAME || /\.vercel-dns(?:-\d+)?\.com$/.test(host);
}

function onVercel(env: Record<string, string | undefined>): boolean {
  return env.VERCEL === '1' || Boolean(env.VERCEL_URL) || Boolean(env.VERCEL_PROJECT_PRODUCTION_URL);
}

/** A real DNS hostname. Placeholders such as your_vercel_domain are rejected. */
export function usableCnameTarget(value: string | null | undefined): string {
  const host = normalizeHost(value);
  if (!host || !host.includes('.') || host.includes('_')) return '';
  return host;
}

function deploymentHosts(env: Record<string, string | undefined>): Set<string> {
  return new Set(
    [env.VERCEL_URL, env.VERCEL_BRANCH_URL].map((value) => normalizeHost(value)).filter(Boolean),
  );
}

/**
 * Stable host a tracking CNAME should point at.
 * Skips the per-deployment Vercel URL. That URL changes on every deploy.
 */
export function trackingCnameTarget(env: Record<string, string | undefined>): string {
  const explicit = usableCnameTarget(env.AFFLUXA_TRACKING_CNAME_TARGET);
  if (explicit) return explicit;
  if (onVercel(env)) return VERCEL_ASSIGNED_CNAME;
  const deployment = deploymentHosts(env);
  const hosts = appHostsFromEnv(env).map((host) => usableCnameTarget(host)).filter((host) => host && !deployment.has(host));
  const projectAlias = hosts.find((host) => host.endsWith('.vercel.app'));
  return projectAlias || hosts[0] || 'track.affluxa.app';
}

/**
 * Pick the host Check and verify should expect.
 * On Vercel the one allowed CNAME points at cname.vercel-dns.com. A placeholder is not used.
 */
export function chooseCnameTarget(input: {
  stored: string | null | undefined;
  observed: readonly string[];
  env: Record<string, string | undefined>;
}): string {
  const explicit = usableCnameTarget(input.env.AFFLUXA_TRACKING_CNAME_TARGET);
  if (explicit) return explicit;
  const observed = input.observed.map((value) => usableCnameTarget(value)).filter(Boolean);
  const assigned = observed.find((host) => isVercelAssignedCname(host));
  if (assigned) return assigned;
  if (onVercel(input.env)) return VERCEL_ASSIGNED_CNAME;
  const stored = usableCnameTarget(input.stored);
  if (stored) return stored;
  const deployment = deploymentHosts(input.env);
  const alias = observed.find((host) => host.endsWith('.vercel.app') && !deployment.has(host));
  if (alias) return alias;
  return trackingCnameTarget(input.env);
}

/**
 * The admin app loads on its own hosts and on any host that is not a registered
 * tracking domain. Only a registered tracking hostname is limited to `/r`.
 */
/**
 * App hosts never need the tracking-domain lookup. Middleware can skip that
 * request and let the page render immediately.
 */
export function hostSkipsTrackingLookup(
  host: string | null | undefined,
  appHosts: readonly string[],
): boolean {
  const normalized = normalizeHost(host);
  if (!normalized || normalized === 'localhost' || normalized === '127.0.0.1' || normalized.endsWith('.vercel.app')) {
    return true;
  }
  return appHosts.some((item) => normalizeHost(item) === normalized);
}

export function trackingHostGate(input: {
  host: string | null | undefined;
  pathname: string;
  appHosts: readonly string[];
  trackingHosts?: readonly string[];
}): 'app' | 'allow' | 'deny' {
  const host = normalizeHost(input.host);
  if (!host || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.vercel.app')) return 'app';
  const apps = new Set(input.appHosts.map((item) => normalizeHost(item)).filter(Boolean));
  if (apps.has(host)) return 'app';
  const tracking = new Set((input.trackingHosts ?? []).map((item) => normalizeHost(item)).filter(Boolean));
  if (!tracking.has(host)) return 'app';
  if (input.pathname === '/r' || input.pathname.startsWith('/r/')) return 'allow';
  return 'deny';
}
