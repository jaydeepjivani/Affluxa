import {
  canTransitionCampaignStatus,
  paginateArray,
  parsePageParams,
  sanitizeCampaignSearch,
  auditChangeMetadata,
  isHostBrandHostname,
  validateCampaignWrite,
  type CampaignRecord,
  type CampaignStatus,
  type HostBrandHostname,
  type PageResult,
} from '@affluxa/shared';
import { clearRefCache } from '@/lib/affiliate-campaigns/ref-cache';
import { createClient } from '@/lib/supabase/server';
import { assertDomainAssignable } from '@/lib/tracking-domains/domain-service';
import { resolveCampaignHostScope } from '@/lib/campaigns/campaign-host-scope';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function mapRow(row: Record<string, unknown>): CampaignRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    vertical: (row.vertical as string | null) ?? null,
    category: (row.category as string | null) ?? null,
    status: row.status as CampaignStatus,
    payout_amount:
      row.payout_amount == null ? null : Number(row.payout_amount),
    payout_currency: String(row.payout_currency),
    payout_model: row.payout_model as CampaignRecord['payout_model'],
    daily_cap: row.daily_cap == null ? null : Number(row.daily_cap),
    total_cap: row.total_cap == null ? null : Number(row.total_cap),
    allowed_regions: Array.isArray(row.allowed_regions)
      ? (row.allowed_regions as string[])
      : [],
    external_campaign_id: (row.external_campaign_id as string | null) ?? null,
    availability_notes: String(row.availability_notes ?? ''),
    starts_at: (row.starts_at as string | null) ?? null,
    ends_at: (row.ends_at as string | null) ?? null,
    tracking_domain_id: (row.tracking_domain_id as string | null) ?? null,
    hostname: isHostBrandHostname(String(row.hostname ?? ''))
      ? (row.hostname as HostBrandHostname)
      : null,
    short_code: row.short_code == null ? null : String(row.short_code),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

const SELECT_COLS =
  'id, name, vertical, category, status, payout_amount, payout_currency, payout_model, daily_cap, total_cap, allowed_regions, external_campaign_id, availability_notes, starts_at, ends_at, tracking_domain_id, hostname, short_code, created_at, updated_at';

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
    resource_type: 'campaign',
    resource_id: resourceId,
    metadata,
  });
  return error ? error.message : null;
}

export async function listCampaigns(options?: {
  status?: string;
  q?: string;
  page?: string;
  pageSize?: string;
  hostname?: string;
}): Promise<ServiceResult<PageResult<CampaignRecord>>> {
  const supabase = await createClient();
  let query = supabase
    .from('campaigns')
    .select(SELECT_COLS)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  if (options?.status) {
    if (!['draft', 'active', 'paused', 'archived'].includes(options.status)) {
      return { ok: false, error: 'status filter is invalid.', status: 400 };
    }
    query = query.eq('status', options.status);
  }
  if (options?.hostname) {
    if (!isHostBrandHostname(options.hostname)) {
      return { ok: false, error: 'hostname filter is invalid.', status: 400 };
    }
    query = query.eq('hostname', options.hostname);
  }
  if (options?.q) {
    const q = sanitizeCampaignSearch(options.q);
    if (q) {
      query = query.or(
        `name.ilike.%${q}%,vertical.ilike.%${q}%,category.ilike.%${q}%,external_campaign_id.ilike.%${q}%`,
      );
    }
  }

  const { data, error } = await query;
  if (error) {
    return { ok: false, error: 'Failed to list campaigns.', status: 500 };
  }
  const rows = (data ?? []).map((row) => mapRow(row as Record<string, unknown>));
  return {
    ok: true,
    value: paginateArray(
      rows,
      parsePageParams({ page: options?.page, pageSize: options?.pageSize }),
    ),
  };
}

/** Dropdowns and non-admin lists. Admin and super admin still receive every campaign. */
export async function listCampaignsForActor(
  options?: Parameters<typeof listCampaigns>[0],
): Promise<ServiceResult<PageResult<CampaignRecord>>> {
  const scope = await resolveCampaignHostScope();
  if (scope.mode === 'none') {
    return {
      ok: true,
      value: paginateArray([], parsePageParams({ page: options?.page, pageSize: options?.pageSize })),
    };
  }
  return listCampaigns({
    ...options,
    hostname: scope.mode === 'host' ? scope.hostname : options?.hostname,
  });
}

export async function getCampaign(
  id: string,
): Promise<ServiceResult<CampaignRecord>> {
  if (!isUuid(id)) {
    return { ok: false, error: 'Campaign not found.', status: 404 };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('campaigns')
    .select(SELECT_COLS)
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) {
    return { ok: false, error: 'Failed to load campaign.', status: 500 };
  }
  if (!data) {
    return { ok: false, error: 'Campaign not found.', status: 404 };
  }
  return { ok: true, value: mapRow(data as Record<string, unknown>) };
}

export async function createCampaign(
  input: unknown,
  actorId: string,
): Promise<ServiceResult<CampaignRecord>> {
  const parsed = validateCampaignWrite(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }
  const domain = await assertDomainAssignable(parsed.value.tracking_domain_id);
  if (!domain.ok) return domain;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('campaigns')
    .insert(parsed.value)
    .select(SELECT_COLS)
    .maybeSingle();

  if (error || !data) {
    const duplicate = error?.code === '23505';
    return {
      ok: false,
      error: duplicate
        ? 'external_campaign_id already exists.'
        : 'Failed to create campaign.',
      status: duplicate ? 409 : 500,
    };
  }

  const created = mapRow(data as Record<string, unknown>);
  const auditError = await writeAudit(actorId, 'campaign.create', data.id, auditChangeMetadata(null, created));
  if (auditError) {
    return {
      ok: false,
      error: 'Campaign created but audit log failed.',
      status: 500,
    };
  }

  clearRefCache();
  return { ok: true, value: created };
}

export async function updateCampaign(
  id: string,
  input: unknown,
  actorId: string,
): Promise<ServiceResult<CampaignRecord>> {
  if (!isUuid(id)) {
    return { ok: false, error: 'Campaign not found.', status: 404 };
  }
  const existing = await getCampaign(id);
  if (!existing.ok) return existing;

  const parsed = validateCampaignWrite(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }
  const domain = await assertDomainAssignable(parsed.value.tracking_domain_id);
  if (!domain.ok) return domain;

  if (
    !canTransitionCampaignStatus(existing.value.status, parsed.value.status)
  ) {
    return {
      ok: false,
      error: `Invalid status transition from ${existing.value.status} to ${parsed.value.status}.`,
      status: 400,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('campaigns')
    .update(parsed.value)
    .eq('id', id)
    .select(SELECT_COLS)
    .maybeSingle();

  if (error) {
    const duplicate = error.code === '23505';
    return {
      ok: false,
      error: duplicate
        ? 'external_campaign_id already exists.'
        : 'Failed to update campaign.',
      status: duplicate ? 409 : 500,
    };
  }
  if (!data) {
    return { ok: false, error: 'Campaign not found.', status: 404 };
  }

  const updated = mapRow(data as Record<string, unknown>);
  const auditError = await writeAudit(actorId, 'campaign.update', id, auditChangeMetadata(existing.value, updated));
  if (auditError) {
    return {
      ok: false,
      error: 'Campaign updated but audit log failed.',
      status: 500,
    };
  }

  clearRefCache();
  return { ok: true, value: updated };
}

export async function setCampaignStatus(
  id: string,
  status: string,
  actorId: string,
): Promise<ServiceResult<CampaignRecord>> {
  const existing = await getCampaign(id);
  if (!existing.ok) return existing;

  const next = String(status ?? '') as CampaignStatus;
  if (!canTransitionCampaignStatus(existing.value.status, next)) {
    return {
      ok: false,
      error: `Invalid status transition from ${existing.value.status} to ${next}.`,
      status: 400,
    };
  }

  return updateCampaign(
    id,
    {
      ...existing.value,
      status: next,
    },
    actorId,
  );
}
