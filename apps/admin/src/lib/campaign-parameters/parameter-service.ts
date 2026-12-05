import {
  auditChangeMetadata,
  validateParameterMappingWrite,
  validateParameterProfileWrite,
  type ParameterMappingRecord,
  type ParameterProfileRecord,
  type ParameterProfileStatus,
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

type MappingCopyRow = {
  landing_page_id: string | null;
  source_key: string;
  destination_param: string;
  macro_template: string | null;
  is_required: boolean;
  sort_order: number;
};

/**
 * Rows to insert for a copied profile. A source on another campaign cannot keep
 * its landing pages, so those mappings become campaign-wide and later rows that
 * would repeat a destination parameter are dropped.
 */
export function prepareCopiedMappings(
  rows: readonly MappingCopyRow[],
  sameCampaign: boolean,
): MappingCopyRow[] {
  if (sameCampaign) return rows.map((row) => ({ ...row }));
  const seen = new Set<string>();
  const prepared: MappingCopyRow[] = [];
  for (const row of rows) {
    if (seen.has(row.destination_param)) continue;
    seen.add(row.destination_param);
    prepared.push({ ...row, landing_page_id: null });
  }
  return prepared;
}

export async function createProfile(
  input: unknown,
  actorId: string,
): Promise<ServiceResult<ParameterProfileRecord>> {
  const parsed = validateParameterProfileWrite(input);
  if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 };
  const { source_profile_id: sourceProfileId, ...profileInsert } = parsed.value;

  const supabase = await createClient();
  const { data: campaign } = await supabase
    .from('campaigns')
    .select('id, hostname')
    .eq('id', profileInsert.campaign_id)
    .maybeSingle();
  if (!campaign || (await hostnameBlocked((campaign as { hostname?: string | null }).hostname))) {
    return { ok: false, error: 'campaign_id does not exist.', status: 400 };
  }

  let mappingsToCopy: MappingCopyRow[] = [];
  if (sourceProfileId) {
    const { data: source, error: sourceError } = await supabase
      .from('campaign_parameter_profiles')
      .select('id, campaign_id')
      .eq('id', sourceProfileId)
      .is('deleted_at', null)
      .maybeSingle();
    if (sourceError) {
      return { ok: false, error: 'Failed to load the profile to copy.', status: 500 };
    }
    if (!source) {
      return { ok: false, error: 'Copy source profile does not exist.', status: 400 };
    }
    const { data: mappings, error: mappingsError } = await supabase
      .from('campaign_parameter_mappings')
      .select(
        'landing_page_id, source_key, destination_param, macro_template, is_required, sort_order',
      )
      .eq('profile_id', sourceProfileId)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true });
    if (mappingsError) {
      return { ok: false, error: 'Failed to load mappings to copy.', status: 500 };
    }
    mappingsToCopy = prepareCopiedMappings(
      (mappings ?? []) as MappingCopyRow[],
      String(source.campaign_id) === profileInsert.campaign_id,
    );
  }

  const { data, error } = await supabase
    .from('campaign_parameter_profiles')
    .insert(profileInsert)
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

  if (mappingsToCopy.length > 0) {
    const { error: copyError } = await supabase.from('campaign_parameter_mappings').insert(
      mappingsToCopy.map((row) => ({
        profile_id: data.id,
        landing_page_id: row.landing_page_id,
        source_key: row.source_key,
        destination_param: row.destination_param,
        macro_template: row.macro_template,
        is_required: row.is_required,
        sort_order: row.sort_order,
      })),
    );
    if (copyError) {
      const { error: deleteError } = await supabase
        .from('campaign_parameter_profiles')
        .delete()
        .eq('id', data.id);
      return {
        ok: false,
        error: deleteError
          ? 'Failed to copy parameter mappings. The new profile was left in place; delete it before trying again.'
          : 'Failed to copy parameter mappings.',
        status: 500,
      };
    }
  }

  const auditError = await writeAudit(
    actorId,
    'campaign_parameter_profile.create',
    'campaign_parameter_profile',
    data.id,
    auditChangeMetadata(
      null,
      { campaign_id: data.campaign_id, name: data.name, status: data.status },
      {
        campaign_id: data.campaign_id,
        name: data.name,
        ...(sourceProfileId
          ? {
              copied_from_profile_id: sourceProfileId,
              copied_mapping_count: mappingsToCopy.length,
            }
          : {}),
      },
    ),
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
    auditChangeMetadata(null, {
      profile_id: data.profile_id,
      landing_page_id: data.landing_page_id,
      source_key: data.source_key,
      destination_param: data.destination_param,
      macro_template: data.macro_template,
      is_required: data.is_required,
    }),
  );
  if (auditError) {
    return { ok: false, error: 'Mapping created but audit log failed.', status: 500 };
  }
  return { ok: true, value: mapMapping(data as Record<string, unknown>) };
}
