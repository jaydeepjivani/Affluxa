import { cache } from 'react';
import { isHostBrandHostname, type HostBrandHostname } from '@affluxa/shared';
import { requireAffiliateSession } from '@/lib/auth/affiliate-session';
import { requireAdminSession } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { resolveRequestHostBrand } from '@/lib/system/host-brands';

/**
 * Who may see every campaign, only the request host's campaigns, or none.
 * Admin and super admin are unscoped. Employees and partners follow the host
 * they opened. No session (tests and workers) stays unscoped.
 */
export type CampaignHostScope =
  | { mode: 'all' }
  | { mode: 'host'; hostname: HostBrandHostname }
  | { mode: 'none' };

export function hostScopeForActor(
  role: string | null | undefined,
  requestHostname: string | null | undefined,
): CampaignHostScope {
  if (role === 'admin' || role === 'super_admin' || !role) return { mode: 'all' };
  if (role !== 'employee' && role !== 'affiliate') return { mode: 'all' };
  if (requestHostname && isHostBrandHostname(requestHostname)) {
    return { mode: 'host', hostname: requestHostname };
  }
  return { mode: 'none' };
}

async function loadActorRole(): Promise<string | null> {
  try {
    return (await requireAdminSession()).role;
  } catch {
    try {
      return (await requireAffiliateSession()).role;
    } catch {
      return null;
    }
  }
}

export const resolveCampaignHostScope = cache(async (): Promise<CampaignHostScope> => {
  const role = await loadActorRole();
  if (!role || role === 'admin' || role === 'super_admin') {
    return hostScopeForActor(role, null);
  }
  const brand = await resolveRequestHostBrand();
  return hostScopeForActor(role, brand?.hostname ?? null);
});

/** True when this actor must not use a campaign stored on `hostname`. */
export async function hostnameBlocked(hostname: string | null | undefined): Promise<boolean> {
  const scope = await resolveCampaignHostScope();
  if (scope.mode === 'all') return false;
  if (scope.mode === 'none') return true;
  return hostname !== scope.hostname;
}

/**
 * `'all'` when this actor is not host-scoped. Otherwise the subset of ids on their host.
 * A lookup failure returns an empty set so a scoped user cannot fall through to every campaign.
 */
export async function visibleCampaignIds(ids: readonly (string | null | undefined)[]): Promise<Set<string> | 'all'> {
  const wanted = [...new Set(ids.map((id) => (id ?? '').trim()).filter(Boolean))];
  const scope = await resolveCampaignHostScope();
  if (scope.mode === 'all') return 'all';
  if (scope.mode === 'none' || !wanted.length) return new Set();
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from('campaigns').select('id, hostname').in('id', wanted);
    if (error) return new Set();
    return new Set(
      (data ?? [])
        .filter((row) => String(row.hostname ?? '') === scope.hostname)
        .map((row) => String(row.id)),
    );
  } catch {
    return new Set();
  }
}

/** True when any id is missing or belongs to another host for this actor. */
export async function anyCampaignHiddenFromActor(ids: readonly (string | null | undefined)[]): Promise<boolean> {
  const wanted = [...new Set(ids.map((id) => (id ?? '').trim()).filter(Boolean))];
  if (!wanted.length) return false;
  const visible = await visibleCampaignIds(wanted);
  if (visible === 'all') return false;
  return wanted.some((id) => !visible.has(id));
}
