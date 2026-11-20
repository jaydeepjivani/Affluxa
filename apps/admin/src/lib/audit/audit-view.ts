/** Pure helpers for /audit-logs (safe for client components). */

export const AUDIT_RESOURCE_TYPES = [
  'affiliate_company',
  'campaign',
  'landing_page',
  'affiliate_campaign',
  'campaign_parameter_profile',
  'campaign_parameter_mapping',
  'lead',
  'rotator',
  'invoice',
  'whatsapp_settings',
  'system_settings',
] as const;

/** Action domains shown as quick filters (matched as a substring of the action, like the Action filter). */
export const AUDIT_DOMAINS = ['affiliate', 'campaign', 'landing_page', 'lead', 'rotator', 'tracking_link', 'postback', 'invoice', 'whatsapp', 'system'] as const;

const RESOURCE_PAGES: Record<string, { label: string; href: (id: string) => string }> = {
  affiliate_company: { label: 'affiliate', href: (id) => `/affiliates/${id}` },
  campaign: { label: 'campaign', href: (id) => `/campaigns/${id}` },
  landing_page: { label: 'landing page', href: (id) => `/landing-pages/${id}` },
  affiliate_campaign: { label: 'assignments', href: () => '/assignments' },
  campaign_parameter_profile: { label: 'campaign parameters', href: () => '/campaign-parameters' },
  campaign_parameter_mapping: { label: 'campaign parameters', href: () => '/campaign-parameters' },
  lead: { label: 'lead', href: (id) => `/leads/${id}` },
  rotator: { label: 'rotator', href: (id) => `/rotators/${id}` },
  invoice: { label: 'invoice', href: (id) => `/invoices/${id}` },
  postback: { label: 'postbacks', href: () => '/postbacks' },
  tracking_link: { label: 'tracking links', href: () => '/tracking-links' },
  whatsapp_settings: { label: 'WhatsApp settings', href: () => '/whatsapp' },
  system_settings: { label: 'system settings', href: () => '/system' },
};

/** Where an audited resource lives in the admin, if it has a page. */
export function resourceLink(resourceType: string, resourceId: string | null): { label: string; href: string } | null {
  const page = RESOURCE_PAGES[resourceType];
  if (!page) return null;
  const href = page.href(resourceId ?? '');
  if (href.endsWith('/')) return null;
  return { label: page.label, href };
}

/** "UTC ISO minus h hours", shaped like a datetime-local value (YYYY-MM-DDTHH:mm). */
export function auditQuickRanges(nowIso: string): Array<{ label: string; from: string }> {
  const now = Date.parse(nowIso);
  const ago = (hours: number) => new Date(now - hours * 3600_000).toISOString().slice(0, 16);
  return [
    { label: '24h', from: ago(24) },
    { label: '7 days', from: ago(24 * 7) },
    { label: '30 days', from: ago(24 * 30) },
  ];
}

/** Metadata as readable JSON (already redacted by the service). */
export function formatMetadata(metadata: Record<string, unknown>): string {
  try {
    return JSON.stringify(metadata, null, 2);
  } catch {
    return String(metadata);
  }
}

export function countRedacted(metadata: Record<string, unknown>): number {
  return (JSON.stringify(metadata).match(/\[REDACTED\]/g) ?? []).length;
}

/** Same date/time format the page has always used (en-IN, Asia/Calcutta), split for the table. */
export function istParts(iso: string): { day: string; time: string; full: string } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { day: iso, time: '', full: iso };
  const full = date.toLocaleString('en-IN', { timeZone: 'Asia/Calcutta' });
  const day = date.toLocaleDateString('en-IN', { timeZone: 'Asia/Calcutta', day: '2-digit', month: 'short', year: 'numeric' });
  const time = date.toLocaleTimeString('en-IN', { timeZone: 'Asia/Calcutta', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  return { day, time, full };
}
