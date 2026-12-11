import { headers } from 'next/headers';
import { appHostsFromEnv, HOST_BRAND_HOSTS } from '@affluxa/shared';
import { listTrackingDomains } from '@/lib/tracking-domains/domain-service';
import { linkTestHostName } from './browser-capture';

function addHost(hosts: Set<string>, value: string | null | undefined) {
  const host = linkTestHostName(value);
  if (host) hosts.add(host);
}

async function requestHost(): Promise<string> {
  const headerStore = await headers();
  return headerStore.get('x-forwarded-host') ?? headerStore.get('host') ?? '';
}

async function activeTrackingHosts(): Promise<string[]> {
  const hosts = new Set<string>();
  const domains = await listTrackingDomains().catch(() => null);
  if (domains && domains.ok) {
    for (const domain of domains.value) {
      if (!domain.deleted_at && domain.status !== 'disabled') addHost(hosts, domain.hostname);
    }
  }
  return [...hosts];
}

/**
 * Hosts the test window should visit before the partner link.
 * The browser adds the company domain in the address bar. This list is only
 * extra tracking domains, so a test on crm.adtekneka.com does not open leads.adafftech.com.
 */
export async function linkTestPopupHosts(): Promise<string[]> {
  return activeTrackingHosts();
}

/** Hosts a captured /r URL may belong to. Includes both company domains. */
export async function linkTestTrackingHosts(capturedUrl?: string): Promise<string[]> {
  const hosts = new Set<string>();
  addHost(hosts, await requestHost());
  for (const host of HOST_BRAND_HOSTS) addHost(hosts, host);
  for (const host of appHostsFromEnv(process.env)) addHost(hosts, host);
  for (const host of await activeTrackingHosts()) addHost(hosts, host);
  if (capturedUrl) {
    try {
      addHost(hosts, new URL(capturedUrl).hostname);
    } catch {
      // The preview reports an invalid URL itself.
    }
  }
  return [...hosts];
}
