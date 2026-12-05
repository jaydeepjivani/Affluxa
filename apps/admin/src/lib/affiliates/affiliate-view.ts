import { DEFAULT_SYSTEM_SETTINGS, type AuditExplorerRecord } from '@affluxa/shared';
import { listAuditLogsAll } from '@/lib/audit/audit-service';
import { formatMetadata } from '@/lib/audit/audit-view';
import { loadActorNames, type ActorName } from '@/lib/audit/actor-names';
import type { ActivityLogEntry } from '@/lib/activity/activity-log';
import { resolveRequestHostBrand } from '@/lib/system/host-brands';
import { getSystemSettings } from '@/lib/system/settings-service';

/** Brand name + reporting timezone. The name follows the request host; timezone stays shared. */
export async function loadAdminLocale(): Promise<{ brand: string; timezone: string }> {
  try {
    const [settings, hostBrand] = await Promise.all([getSystemSettings(), resolveRequestHostBrand()]);
    return {
      brand: hostBrand?.system_name || settings.system_name,
      timezone: settings.timezone || 'UTC',
    };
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

export type AffiliateActivity = ActivityLogEntry;

/** One audit row shaped for the activity table and its side drawer. */
export function auditItemToActivity(
  item: AuditExplorerRecord,
  timeZone: string,
  actors: Record<string, ActorName> = {},
): AffiliateActivity {
  const actor = item.actor_id ? actors[item.actor_id] : undefined;
  return {
    id: item.id,
    createdAt: item.created_at,
    when: formatAffiliateDateTime(item.created_at, timeZone),
    action: item.action,
    detail: describeAuditMetadata(item.metadata),
    actorId: item.actor_id,
    actorLabel: actor?.name ?? (item.actor_id ? `${item.actor_id.slice(0, 8)}…` : 'System'),
    resourceType: item.resource_type,
    resourceId: item.resource_id,
    correlationId: item.correlation_id,
    before: item.before_summary,
    after: item.after_summary,
    metadata: formatMetadata(item.metadata),
  };
}

/** Readable summary of an audit entry's metadata, e.g. "status: suspended". */
export function describeAuditMetadata(metadata: Record<string, unknown>): string {
  const parts = Object.entries(metadata)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .slice(0, 3)
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : typeof value === 'object' ? JSON.stringify(value) : String(value)}`);
  return parts.length ? parts.join(' · ') : '—';
}

/** Audit entries for one resource (empty if the audit log can't be read). */
export async function loadResourceActivity(
  resourceType: string,
  resourceId: string,
  timeZone: string,
): Promise<AffiliateActivity[]> {
  try {
    const result = await listAuditLogsAll({ resource_type: resourceType, q: resourceId });
    if (!result.ok) return [];
    const items = result.value.filter((item) => item.resource_id === resourceId);
    const actors = await loadActorNames(items.map((item) => item.actor_id));
    return items.map((item) => auditItemToActivity(item, timeZone, actors));
  } catch {
    return [];
  }
}

/** Latest audit entries for one affiliate company (empty if the audit log can't be read). */
export function loadAffiliateActivity(affiliateId: string, timeZone: string): Promise<AffiliateActivity[]> {
  return loadResourceActivity('affiliate_company', affiliateId, timeZone);
}
