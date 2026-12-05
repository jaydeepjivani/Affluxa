import { isAdminRole } from '@affluxa/shared';
import { requireAdminSession } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';

/** Admin and super admin see every partner. An employee sees only partners they manage. */
export type PartnerScope =
  | { mode: 'all' }
  | { mode: 'assigned'; managerId: string; affiliateIds: string[] };

export type AffiliateListGate =
  | { kind: 'all' }
  | { kind: 'eq'; id: string }
  | { kind: 'in'; ids: string[] }
  | { kind: 'empty' };

/**
 * Staff session decides the scope. When no staff session is present (tests, workers,
 * the partner portal), callers that already bind an affiliate id keep their own filter.
 */
export async function resolvePartnerScope(): Promise<PartnerScope> {
  try {
    const profile = await requireAdminSession();
    if (profile.role !== 'employee' || isAdminRole(profile.role)) {
      return { mode: 'all' };
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('affiliate_companies')
      .select('id')
      .eq('manager_id', profile.id)
      .is('deleted_at', null);
    if (error) {
      return { mode: 'assigned', managerId: profile.id, affiliateIds: [] };
    }
    return {
      mode: 'assigned',
      managerId: profile.id,
      affiliateIds: (data ?? []).map((row) => String(row.id)),
    };
  } catch {
    return { mode: 'all' };
  }
}

export function affiliateListGate(scope: PartnerScope, requested?: string | null): AffiliateListGate {
  const request = requested?.trim() || null;
  if (scope.mode === 'all') {
    return request ? { kind: 'eq', id: request } : { kind: 'all' };
  }
  if (request) {
    return scope.affiliateIds.includes(request) ? { kind: 'eq', id: request } : { kind: 'empty' };
  }
  return scope.affiliateIds.length ? { kind: 'in', ids: scope.affiliateIds } : { kind: 'empty' };
}

export function retainAffiliateRows<T>(
  scope: PartnerScope,
  rows: readonly T[],
  affiliateId: (row: T) => string | null | undefined,
): T[] {
  if (scope.mode === 'all') return [...rows];
  const allowed = new Set(scope.affiliateIds);
  return rows.filter((row) => {
    const id = affiliateId(row);
    return id != null && allowed.has(id);
  });
}

export async function affiliateIsHidden(affiliateId: string | null | undefined): Promise<boolean> {
  const scope = await resolvePartnerScope();
  if (scope.mode === 'all') return false;
  if (!affiliateId) return true;
  return !scope.affiliateIds.includes(affiliateId);
}

/** Null when the partner is visible. A message when an employee must not touch it. */
export async function assertAffiliateVisible(affiliateId: string): Promise<string | null> {
  if (await affiliateIsHidden(affiliateId)) return 'Affiliate not found.';
  return null;
}

/** Employee invoice generation is limited to partners they manage. */
export async function limitAffiliateIds(ids: string[] | undefined): Promise<string[] | undefined> {
  const scope = await resolvePartnerScope();
  if (scope.mode === 'all') return ids;
  const allowed = new Set(scope.affiliateIds);
  return (ids ?? scope.affiliateIds).filter((id) => allowed.has(id));
}
