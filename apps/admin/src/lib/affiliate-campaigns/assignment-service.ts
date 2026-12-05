import {
  auditChangeMetadata,
  validateAffiliateCampaignWrite,
  type AffiliateCampaignRecord,
  type AssignmentStatus,
} from '@affluxa/shared';
import { affiliateIsHidden, affiliateListGate, assertAffiliateVisible, resolvePartnerScope } from '@/lib/affiliates/partner-scope';
import { hostnameBlocked } from '@/lib/campaigns/campaign-host-scope';
import { createClient } from '@/lib/supabase/server';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

const SELECT_COLS =
  'id, affiliate_id, campaign_id, status, payout_amount, payout_currency, payout_model, permissions, activated_at, deactivated_at, notes, created_at, updated_at';

function mapRow(row: Record<string, unknown>): AffiliateCampaignRecord {
  return {
    id: String(row.id),
    affiliate_id: String(row.affiliate_id),
    campaign_id: String(row.campaign_id),
    status: row.status as AssignmentStatus,
    payout_amount: row.payout_amount == null ? null : Number(row.payout_amount),
    payout_currency: (row.payout_currency as string | null) ?? null,
    payout_model: (row.payout_model as AffiliateCampaignRecord['payout_model']) ?? null,
    permissions:
      row.permissions && typeof row.permissions === 'object'
        ? (row.permissions as Record<string, unknown>)
        : {},
    activated_at: (row.activated_at as string | null) ?? null,
    deactivated_at: (row.deactivated_at as string | null) ?? null,
    notes: String(row.notes ?? ''),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

async function writeAudit(
  actorId: string,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown> = {},
): Promise<string | null> {
  const supabase = await createClient();
  const { error } = await supabase.from('admin_audit_logs').insert({
    actor_id: actorId,
    action,
    resource_type: 'affiliate_campaign',
    resource_id: resourceId,
    metadata,
  });
  return error ? error.message : null;
}

async function assertRefs(
  affiliateId: string,
  campaignId: string,
): Promise<string | null> {
  const supabase = await createClient();
  const [{ data: affiliate }, { data: campaign }] = await Promise.all([
    supabase.from('affiliate_companies').select('id').eq('id', affiliateId).maybeSingle(),
    supabase.from('campaigns').select('id, hostname').eq('id', campaignId).maybeSingle(),
  ]);
  if (!affiliate) return 'affiliate_id does not exist.';
  if (!campaign) return 'campaign_id does not exist.';
  if (await hostnameBlocked((campaign as { hostname?: string | null }).hostname)) {
    return 'campaign_id does not exist.';
  }
  return null;
}

async function supabasePair(
  affiliateId: string,
  campaignId: string,
): Promise<ServiceResult<{
  id: string;
  activated_at: string | null;
  status: string;
  payout_amount: number | null;
  payout_currency: string;
  payout_model: string;
  notes: string | null;
  permissions: unknown;
} | null>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('affiliate_campaigns')
    .select('id, activated_at, status, payout_amount, payout_currency, payout_model, notes, permissions')
    .eq('affiliate_id', affiliateId)
    .eq('campaign_id', campaignId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) {
    return { ok: false, error: 'Failed to save assignment.', status: 500 };
  }
  return { ok: true, value: data ?? null };
}

export async function listAssignments(options?: {
  affiliate_id?: string;
  campaign_id?: string;
  status?: string;
}): Promise<ServiceResult<AffiliateCampaignRecord[]>> {
  if (options?.affiliate_id && !isUuid(options.affiliate_id)) {
    return { ok: false, error: 'affiliate_id filter is invalid.', status: 400 };
  }
  const gate = affiliateListGate(await resolvePartnerScope(), options?.affiliate_id);
  if (gate.kind === 'empty') return { ok: true, value: [] };

  const supabase = await createClient();
  let query = supabase
    .from('affiliate_campaigns')
    .select(SELECT_COLS)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  if (gate.kind === 'eq') query = query.eq('affiliate_id', gate.id);
  if (gate.kind === 'in') query = query.in('affiliate_id', gate.ids);

  if (options?.status) {
    if (!['active', 'inactive'].includes(options.status)) {
      return { ok: false, error: 'status filter is invalid.', status: 400 };
    }
    query = query.eq('status', options.status);
  }
  if (options?.campaign_id) {
    if (!isUuid(options.campaign_id)) {
      return { ok: false, error: 'campaign_id filter is invalid.', status: 400 };
    }
    query = query.eq('campaign_id', options.campaign_id);
  }

  const { data, error } = await query;
  if (error) {
    return { ok: false, error: 'Failed to list assignments.', status: 500 };
  }
  return {
    ok: true,
    value: (data ?? []).map((row) => mapRow(row as Record<string, unknown>)),
  };
}

export async function getAssignment(
  id: string,
): Promise<ServiceResult<AffiliateCampaignRecord>> {
  if (!isUuid(id)) {
    return { ok: false, error: 'Assignment not found.', status: 404 };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('affiliate_campaigns')
    .select(SELECT_COLS)
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) {
    return { ok: false, error: 'Failed to load assignment.', status: 500 };
  }
  if (!data) {
    return { ok: false, error: 'Assignment not found.', status: 404 };
  }
  const record = mapRow(data as Record<string, unknown>);
  if (await affiliateIsHidden(record.affiliate_id)) {
    return { ok: false, error: 'Assignment not found.', status: 404 };
  }
  return { ok: true, value: record };
}

export async function upsertAssignment(
  input: unknown,
  actorId: string,
): Promise<ServiceResult<AffiliateCampaignRecord>> {
  const parsed = validateAffiliateCampaignWrite(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }
  const hidden = await assertAffiliateVisible(parsed.value.affiliate_id);
  if (hidden) return { ok: false, error: hidden, status: 404 };
  const refError = await assertRefs(
    parsed.value.affiliate_id,
    parsed.value.campaign_id,
  );
  if (refError) {
    return { ok: false, error: refError, status: 400 };
  }

  const now = new Date().toISOString();
  const existing = await supabasePair(parsed.value.affiliate_id, parsed.value.campaign_id);
  if (!existing.ok) return existing;
  const payload = {
    ...parsed.value,
    activated_at:
      parsed.value.status === 'active'
        ? (existing.value?.activated_at ?? now)
        : (existing.value?.activated_at ?? null),
    deactivated_at: parsed.value.status === 'inactive' ? now : null,
  };

  const supabase = await createClient();
  // The live pair is unique only while deleted_at is null, so PostgREST
  // cannot target that index with ON CONFLICT (affiliate_id, campaign_id).
  const write = existing.value
    ? supabase
        .from('affiliate_campaigns')
        .update(payload)
        .eq('id', existing.value.id)
        .is('deleted_at', null)
    : supabase.from('affiliate_campaigns').insert(payload);
  const { data, error } = await write.select(SELECT_COLS).maybeSingle();

  if (error || !data) {
    if (error?.code === '23505') {
      return {
        ok: false,
        error: 'This partner is already assigned to that campaign.',
        status: 409,
      };
    }
    return { ok: false, error: 'Failed to save assignment.', status: 500 };
  }

  const auditError = await writeAudit(
    actorId,
    parsed.value.status === 'active'
      ? 'affiliate_campaign.assign'
      : 'affiliate_campaign.unassign',
    data.id,
    auditChangeMetadata(
      existing.value
        ? {
            status: existing.value.status,
            payout_amount: existing.value.payout_amount,
            payout_currency: existing.value.payout_currency,
            payout_model: existing.value.payout_model,
            notes: existing.value.notes,
            permissions: existing.value.permissions,
          }
        : null,
      {
        affiliate_id: data.affiliate_id,
        campaign_id: data.campaign_id,
        status: data.status,
        payout_amount: data.payout_amount,
        payout_currency: data.payout_currency,
        payout_model: data.payout_model,
        notes: data.notes,
        permissions: data.permissions,
      },
    ),
  );
  if (auditError) {
    return {
      ok: false,
      error: 'Assignment saved but audit log failed.',
      status: 500,
    };
  }

  return { ok: true, value: mapRow(data as Record<string, unknown>) };
}

export async function setAssignmentStatus(
  id: string,
  status: string,
  actorId: string,
): Promise<ServiceResult<AffiliateCampaignRecord>> {
  const existing = await getAssignment(id);
  if (!existing.ok) return existing;
  return upsertAssignment(
    {
      ...existing.value,
      status,
    },
    actorId,
  );
}
