import {
  validateParameterMappingWrite,
  validateParameterProfileWrite,
  type ParameterMappingRecord,
  type ParameterProfileRecord,
  type ParameterProfileStatus,
} from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

async function writeAudit(
  actorId: string,
  action: string,
  resourceType: string,
  resourceId: string,
  metadata: Record<string, unknown> = {},
): Promise<string | null> {
  const supabase = await createClient();
  const { error } = await supabase.from('admin_audit_logs').insert({
    actor_id: actorId,
    action,
    resource_type: resourceType,
    resource_id: resourceId,
    metadata,
  });
  return error ? error.message : null;
}

function mapProfile(row: Record<string, unknown>): ParameterProfileRecord {
  return {
    id: String(row.id),
    campaign_id: String(row.campaign_id),
    name: String(row.name),
    status: row.status as ParameterProfileStatus,
    description: String(row.description ?? ''),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function mapMapping(row: Record<string, unknown>): ParameterMappingRecord {
  return {
    id: String(row.id),
    profile_id: String(row.profile_id),
    landing_page_id: (row.landing_page_id as string | null) ?? null,
    source_key: String(row.source_key),
    destination_param: String(row.destination_param),
    macro_template: (row.macro_template as string | null) ?? null,
    is_required: Boolean(row.is_required),
    sort_order: Number(row.sort_order ?? 0),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export async function listProfiles(
  campaignId?: string,
): Promise<ServiceResult<ParameterProfileRecord[]>> {
  const supabase = await createClient();
  let query = supabase
    .from('campaign_parameter_profiles')
    .select('*')
    .is('deleted_at', null)
    .order('created_at', { ascending: false });
  if (campaignId) {
    if (!isUuid(campaignId)) {
      return { ok: false, error: 'campaign_id filter is invalid.', status: 400 };
    }
    query = query.eq('campaign_id', campaignId);
  }
  const { data, error } = await query;
  if (error) return { ok: false, error: 'Failed to list profiles.', status: 500 };
  return {
    ok: true,
    value: (data ?? []).map((row) => mapProfile(row as Record<string, unknown>)),
  };
}

export async function createProfile(
  input: unknown,
  actorId: string,
): Promise<ServiceResult<ParameterProfileRecord>> {
  const parsed = validateParameterProfileWrite(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  const supabase = await createClient();
  const { data: campaign } = await supabase
    .from('campaigns')
    .select('id')
    .eq('id', parsed.value.campaign_id)
    .maybeSingle();
  if (!campaign) {
    return { ok: false, error: 'campaign_id does not exist.', status: 400 };
  }

  const { data, error } = await supabase
    .from('campaign_parameter_profiles')
    .insert(parsed.value)
    .select('*')
    .maybeSingle();
  if (error || !data) {
    return {
      ok: false,
      error:
        error?.code === '23505'
          ? 'Profile name already exists for campaign.'
          : 'Failed to create profile.',
      status: error?.code === '23505' ? 409 : 500,
    };
  }
  const auditError = await writeAudit(
    actorId,
    'campaign_parameter_profile.create',
    'campaign_parameter_profile',
    data.id,
    { campaign_id: data.campaign_id, name: data.name },
  );
  if (auditError) {
    return { ok: false, error: 'Profile created but audit log failed.', status: 500 };
  }
  return { ok: true, value: mapProfile(data as Record<string, unknown>) };
}

export async function listMappings(
  profileId: string,
): Promise<ServiceResult<ParameterMappingRecord[]>> {
  if (!isUuid(profileId)) {
    return { ok: false, error: 'profile_id is invalid.', status: 400 };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('campaign_parameter_mappings')
    .select('*')
    .eq('profile_id', profileId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true });
  if (error) return { ok: false, error: 'Failed to list mappings.', status: 500 };
  return {
    ok: true,
    value: (data ?? []).map((row) => mapMapping(row as Record<string, unknown>)),
  };
}

export async function createMapping(
  input: unknown,
  actorId: string,
): Promise<ServiceResult<ParameterMappingRecord>> {
  const parsed = validateParameterMappingWrite(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from('campaign_parameter_profiles')
    .select('id')
    .eq('id', parsed.value.profile_id)
    .maybeSingle();
  if (!profile) {
    return { ok: false, error: 'profile_id does not exist.', status: 400 };
  }
  if (parsed.value.landing_page_id) {
    const { data: page } = await supabase
      .from('landing_pages')
      .select('id')
      .eq('id', parsed.value.landing_page_id)
      .maybeSingle();
    if (!page) {
      return { ok: false, error: 'landing_page_id does not exist.', status: 400 };
    }
  }

  const { data, error } = await supabase
    .from('campaign_parameter_mappings')
    .insert(parsed.value)
    .select('*')
    .maybeSingle();
  if (error || !data) {
    return {
      ok: false,
      error:
        error?.code === '23505'
          ? 'Destination parameter already mapped for this profile/page.'
          : 'Failed to create mapping.',
      status: error?.code === '23505' ? 409 : 500,
    };
  }
  const auditError = await writeAudit(
    actorId,
    'campaign_parameter_mapping.create',
    'campaign_parameter_mapping',
    data.id,
    {
      profile_id: data.profile_id,
      source_key: data.source_key,
      destination_param: data.destination_param,
    },
  );
  if (auditError) {
    return { ok: false, error: 'Mapping created but audit log failed.', status: 500 };
  }
  return { ok: true, value: mapMapping(data as Record<string, unknown>) };
}
