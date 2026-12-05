import {
  auditChangeMetadata,
  isAssignableLandingPage,
  sanitizeLandingPageSearch,
  validateLandingPageWrite,
  type LandingPageRecord,
  type LandingPageStatus,
} from '@affluxa/shared';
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
  'id, campaign_id, label, destination_url, status, labels, health_status, health_checked_at, health_notes, external_landing_page_id, short_code, created_at, updated_at';

function mapRow(row: Record<string, unknown>): LandingPageRecord {
  return {
    id: String(row.id),
    campaign_id: String(row.campaign_id),
    label: String(row.label),
    destination_url: String(row.destination_url),
    status: row.status as LandingPageStatus,
    labels: Array.isArray(row.labels) ? (row.labels as string[]) : [],
    health_status: row.health_status as LandingPageRecord['health_status'],
    health_checked_at: (row.health_checked_at as string | null) ?? null,
    health_notes: String(row.health_notes ?? ''),
    external_landing_page_id:
      (row.external_landing_page_id as string | null) ?? null,
    short_code: row.short_code == null ? null : String(row.short_code),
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
    resource_type: 'landing_page',
    resource_id: resourceId,
    metadata,
  });
  return error ? error.message : null;
}

async function assertCampaignExists(campaignId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('campaigns')
    .select('id, hostname')
    .eq('id', campaignId)
    .maybeSingle();
  if (error) return 'Failed to validate campaign association.';
  if (!data) return 'campaign_id does not reference an existing campaign.';
  if (await hostnameBlocked((data as { hostname?: string | null }).hostname)) {
    return 'campaign_id does not reference an existing campaign.';
  }
  return null;
}

export async function listLandingPages(options?: {
  status?: string;
  campaign_id?: string;
  q?: string;
  assignable_only?: boolean;
}): Promise<ServiceResult<LandingPageRecord[]>> {
  const supabase = await createClient();
  let query = supabase
    .from('landing_pages')
    .select(SELECT_COLS)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  if (options?.status) {
    if (!['draft', 'approved', 'disabled', 'unhealthy'].includes(options.status)) {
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
  if (options?.q) {
    const q = sanitizeLandingPageSearch(options.q);
    if (q) {
      query = query.or(
        `label.ilike.%${q}%,destination_url.ilike.%${q}%,external_landing_page_id.ilike.%${q}%`,
      );
    }
  }

  const { data, error } = await query;
  if (error) {
    return { ok: false, error: 'Failed to list landing pages.', status: 500 };
  }

  let rows = (data ?? []).map((row) => mapRow(row as Record<string, unknown>));
  if (options?.assignable_only) {
    rows = rows.filter((row) => isAssignableLandingPage(row));
  }
  return { ok: true, value: rows };
}

export async function getLandingPage(
  id: string,
): Promise<ServiceResult<LandingPageRecord>> {
  if (!isUuid(id)) {
    return { ok: false, error: 'Landing page not found.', status: 404 };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('landing_pages')
    .select(SELECT_COLS)
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) {
    return { ok: false, error: 'Failed to load landing page.', status: 500 };
  }
  if (!data) {
    return { ok: false, error: 'Landing page not found.', status: 404 };
  }
  return { ok: true, value: mapRow(data as Record<string, unknown>) };
}

export async function createLandingPage(
  input: unknown,
  actorId: string,
): Promise<ServiceResult<LandingPageRecord>> {
  const parsed = validateLandingPageWrite(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }
  const campaignError = await assertCampaignExists(parsed.value.campaign_id);
  if (campaignError) {
    return { ok: false, error: campaignError, status: 400 };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('landing_pages')
    .insert(parsed.value)
    .select(SELECT_COLS)
    .maybeSingle();

  if (error || !data) {
    const duplicate = error?.code === '23505';
    return {
      ok: false,
      error: duplicate
        ? 'external_landing_page_id already exists.'
        : 'Failed to create landing page.',
      status: duplicate ? 409 : 500,
    };
  }

  const created = mapRow(data as Record<string, unknown>);
  const auditError = await writeAudit(actorId, 'landing_page.create', data.id, auditChangeMetadata(null, created));
  if (auditError) {
    return {
      ok: false,
      error: 'Landing page created but audit log failed.',
      status: 500,
    };
  }

  return { ok: true, value: created };
}

export async function updateLandingPage(
  id: string,
  input: unknown,
  actorId: string,
): Promise<ServiceResult<LandingPageRecord>> {
  const existing = await getLandingPage(id);
  if (!existing.ok) return existing;
  const parsed = validateLandingPageWrite(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }
  const campaignError = await assertCampaignExists(parsed.value.campaign_id);
  if (campaignError) {
    return { ok: false, error: campaignError, status: 400 };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('landing_pages')
    .update(parsed.value)
    .eq('id', id)
    .select(SELECT_COLS)
    .maybeSingle();

  if (error) {
    const duplicate = error.code === '23505';
    return {
      ok: false,
      error: duplicate
        ? 'external_landing_page_id already exists.'
        : 'Failed to update landing page.',
      status: duplicate ? 409 : 500,
    };
  }
  if (!data) {
    return { ok: false, error: 'Landing page not found.', status: 404 };
  }

  const updated = mapRow(data as Record<string, unknown>);
  const auditError = await writeAudit(
    actorId,
    'landing_page.update',
    id,
    auditChangeMetadata(
      { ...existing.value, assignable: isAssignableLandingPage(existing.value) ? 'yes' : 'no' },
      { ...updated, assignable: isAssignableLandingPage(updated) ? 'yes' : 'no' },
    ),
  );
  if (auditError) {
    return {
      ok: false,
      error: 'Landing page updated but audit log failed.',
      status: 500,
    };
  }

  return { ok: true, value: updated };
}
