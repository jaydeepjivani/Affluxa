import { DEFAULT_SYSTEM_SETTINGS } from '@affluxa/shared';
import { listAuditLogs } from '@/lib/audit/audit-service';
import { getSystemSettings } from '@/lib/system/settings-service';

/** Brand name + reporting timezone for the affiliate pages; defaults if settings can't load. */
export async function loadAdminLocale(): Promise<{ brand: string; timezone: string }> {
  try {
    const settings = await getSystemSettings();
    return { brand: settings.system_name, timezone: settings.timezone || 'UTC' };
  } catch {
    return { brand: DEFAULT_SYSTEM_SETTINGS.system_name, timezone: DEFAULT_SYSTEM_SETTINGS.timezone };
  }
}

function format(iso: string, timeZone: string, options: Intl.DateTimeFormatOptions): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-GB', { ...options, timeZone }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(date);
  }
}

/** "18 Nov 2026" in the platform timezone. Formatted on the server so client markup matches. */
export function formatAffiliateDate(iso: string, timeZone: string): string {
  return format(iso, timeZone, { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatAffiliateDateTime(iso: string, timeZone: string): string {
  return format(iso, timeZone, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export type AffiliateActivity = { id: string; when: string; action: string; detail: string };

/** Readable summary of an audit entry's metadata, e.g. "status: suspended". */
export function describeAuditMetadata(metadata: Record<string, unknown>): string {
  const parts = Object.entries(metadata)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .slice(0, 3)
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : typeof value === 'object' ? JSON.stringify(value) : String(value)}`);
  return parts.length ? parts.join(' · ') : '—';
}

/** Latest audit entries for one resource (empty if the audit log can't be read). */
export async function loadResourceActivity(
  resourceType: string,
  resourceId: string,
  timeZone: string,
): Promise<AffiliateActivity[]> {
  try {
    const result = await listAuditLogs({ resource_type: resourceType, q: resourceId, pageSize: '50' });
    if (!result.ok) return [];
    return result.value.items
      .filter((item) => item.resource_id === resourceId)
      .slice(0, 6)
      .map((item) => ({
        id: item.id,
        when: formatAffiliateDateTime(item.created_at, timeZone),
        action: item.action,
        detail: describeAuditMetadata(item.metadata),
      }));
  } catch {
    return [];
  }
}

/** Latest audit entries for one affiliate company (empty if the audit log can't be read). */
export function loadAffiliateActivity(affiliateId: string, timeZone: string): Promise<AffiliateActivity[]> {
  return loadResourceActivity('affiliate_company', affiliateId, timeZone);
}
