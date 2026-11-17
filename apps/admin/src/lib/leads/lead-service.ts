import {
  filterLeadsInMemory,
  parseLeadListFilters,
  safeDynamicFieldEntries,
  type LeadDetail,
  type LeadListFilters,
  type LeadProjection,
  type PageResult,
} from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';
import {
  getLeadFilterLogs,
  getRuntimeLead,
  listRuntimeLeads,
  listRuntimePayoutHistory,
  listRuntimeStatusHistory,
} from './lead-runtime-store';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

async function writeAudit(
  actorId: string,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  try {
    const supabase = await createClient();
    await supabase.from('admin_audit_logs').insert({
      actor_id: actorId,
      action,
      resource_type: 'lead',
      resource_id: resourceId,
      metadata,
    });
  } catch {
    // Live DB may be unavailable in agent/CI; audit best-effort.
  }
}

export async function listLeads(
  filters?: LeadListFilters,
): Promise<ServiceResult<PageResult<LeadProjection>>> {
  const parsed = parseLeadListFilters(filters);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error, status: 400 };
  }
  const page = filterLeadsInMemory(listRuntimeLeads(), parsed.value);
  return { ok: true, value: page };
}

export async function getLeadDetail(
  id: string,
  actorId?: string,
): Promise<ServiceResult<LeadDetail>> {
  if (!isUuid(id)) {
    return { ok: false, error: 'Lead not found.', status: 404 };
  }
  const lead = getRuntimeLead(id);
  if (!lead) {
    return { ok: false, error: 'Lead not found.', status: 404 };
  }

  if (actorId) {
    await writeAudit(actorId, 'lead.view', id, {
      external_lead_id: lead.external_lead_id,
      fields_keys: Object.keys(lead.fields),
    });
  }

  return {
    ok: true,
    value: {
      ...lead,
      status_history: listRuntimeStatusHistory(id),
      payout_history: listRuntimePayoutHistory(id),
      filter_logs: getLeadFilterLogs().filter((row) => row.lead_id === id),
    },
  };
}

export function leadDynamicFieldsForUi(lead: LeadProjection) {
  return safeDynamicFieldEntries(lead.fields);
}
