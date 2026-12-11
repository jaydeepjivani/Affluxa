import { headers } from 'next/headers';
import { appHostsFromEnv } from '@affluxa/shared';
import { listTrackingDomains } from '@/lib/tracking-domains/domain-service';
import { linkTestHostName } from './browser-capture';

/** Real Affluxa hosts for a link test, including the site that served this request. */
export async function linkTestTrackingHosts(): Promise<string[]> {
  const hosts = new Set<string>();
  const add = (value: string | null | undefined) => {
    const host = linkTestHostName(value);
    if (host) hosts.add(host);
  };
  for (const host of appHostsFromEnv(process.env)) add(host);
  const headerStore = await headers();
  add(headerStore.get('x-forwarded-host') ?? headerStore.get('host'));
  const domains = await listTrackingDomains().catch(() => null);
  if (domains && domains.ok) {
    for (const domain of domains.value) {
      if (!domain.deleted_at && domain.status !== 'disabled') add(domain.hostname);
    }
  }
  return [...hosts];
}
