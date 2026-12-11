import {
  normalizeAffiliateEmail,
  type SignInAccount,
} from '@affluxa/shared';
import { createServiceClient } from '@/lib/supabase/service';

function escapeIlike(value: string): string {
  return value.replace(/[%_\\]/g, '\\$&');
}

/**
 * Accounts that sign in with this address. A second company keeps the same
 * profile email and a different Auth email. Null when the service role is
 * unavailable or the lookup fails — the caller then uses the typed address.
 */
export async function listSignInAccounts(email: string): Promise<SignInAccount[] | null> {
  const normalized = normalizeAffiliateEmail(email);
  if (!normalized) return [];
  let service;
  try {
    service = createServiceClient();
  } catch {
    return null;
  }

  const { data: profiles, error } = await service
    .from('profiles')
    .select('id, email, role, affiliate_id, company_name')
    .is('deleted_at', null)
    .ilike('email', escapeIlike(normalized));
  if (error || !profiles) return null;

  const matches = profiles.filter((row) => normalizeAffiliateEmail(String(row.email ?? '')) === normalized);
  const affiliateIds = [
    ...new Set(matches.map((row) => (row.affiliate_id ? String(row.affiliate_id) : '')).filter(Boolean)),
  ];
  const names = new Map<string, string>();
  const hosts = new Map<string, string | null>();
  if (affiliateIds.length > 0) {
    const { data: companies, error: companyError } = await service
      .from('affiliate_companies')
      .select('id, name, hostname')
      .in('id', affiliateIds)
      .is('deleted_at', null);
    if (companyError) return null;
    for (const row of companies ?? []) {
      names.set(String(row.id), String(row.name));
      hosts.set(String(row.id), row.hostname ? String(row.hostname) : null);
    }
  }

  const accounts: SignInAccount[] = [];
  for (const profile of matches) {
    const { data, error: userError } = await service.auth.admin.getUserById(String(profile.id));
    const authEmail = data.user?.email;
    if (userError || !authEmail) continue;
    const affiliateId = profile.affiliate_id ? String(profile.affiliate_id) : null;
    if (profile.role === 'affiliate') {
      accounts.push({
        id: String(profile.id),
        authEmail,
        companyName: (affiliateId && names.get(affiliateId)) || 'Partner',
        hostname: affiliateId ? hosts.get(affiliateId) ?? null : null,
        kind: 'affiliate',
      });
      continue;
    }
    accounts.push({
      id: String(profile.id),
      authEmail,
      companyName: String(profile.company_name ?? '').trim() || 'Staff',
      hostname: null,
      kind: 'staff',
    });
  }
  return accounts;
}
