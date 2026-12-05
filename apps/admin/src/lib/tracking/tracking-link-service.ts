import { auditChangeMetadata, buildTrackingLink, isShortCode } from '@affluxa/shared';
import { affiliateIsHidden, affiliateListGate, assertAffiliateVisible, resolvePartnerScope } from '@/lib/affiliates/partner-scope';
import { anyCampaignHiddenFromActor } from '@/lib/campaigns/campaign-host-scope';
import { lookupLockedTrackingBase } from '@/lib/tracking-domains/domain-service';
import { createClient } from '@/lib/supabase/server';
import { getTrackingLinkStore } from '@/lib/leads/lead-runtime-store';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import {
  dbInsertTrackingLink,
  dbListTrackingLinks,
  type TrackingLinkRecord,
} from './supabase-tracking-repository';

export type { TrackingLinkRecord };

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function lookupPublicCodes(
  affiliateId: string,
  campaignId: string,
): Promise<{ affiliate: string | null; campaign: string | null }> {
  try {
    const supabase = await createClient();
    const [affiliate, campaign] = await Promise.all([
      supabase.from('affiliate_companies').select('short_code').eq('id', affiliateId).maybeSingle(),
      supabase.from('campaigns').select('short_code').eq('id', campaignId).maybeSingle(),
    ]);
    const affiliateCode = affiliate.data?.short_code;
    const campaignCode = campaign.data?.short_code;
    return {
      affiliate: isShortCode(affiliateCode) ? String(affiliateCode) : null,
      campaign: isShortCode(campaignCode) ? String(campaignCode) : null,
    };
  } catch {
    return { affiliate: null, campaign: null };
  }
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
      resource_type: 'tracking_link',
      resource_id: resourceId,
      metadata,
    });
  } catch {
    // best-effort when DB unavailable
  }
}

export async function listTrackingLinks(options?: {
  affiliate_id?: string;
  campaign_id?: string;
}): Promise<ServiceResult<TrackingLinkRecord[]>> {
  if (options?.affiliate_id && !UUID_RE.test(options.affiliate_id)) {
    return { ok: false, error: 'affiliate_id must be a valid UUID.', status: 400 };
  }
  if (options?.campaign_id && !UUID_RE.test(options.campaign_id)) {
    return { ok: false, error: 'campaign_id must be a valid UUID.', status: 400 };
  }
  const gate = affiliateListGate(await resolvePartnerScope(), options?.affiliate_id);
  if (gate.kind === 'empty') return { ok: true, value: [] };
  const affiliateFilter = gate.kind === 'eq' ? gate.id : undefined;
  if (hasServiceRoleConfigured()) {
    const fromDb = await dbListTrackingLinks({
      affiliate_id: affiliateFilter,
      campaign_id: options?.campaign_id,
    });
    if (fromDb) {
      const rows = gate.kind === 'in' ? fromDb.filter((row) => gate.ids.includes(row.affiliate_id)) : fromDb;
      return { ok: true, value: rows };
    }
  }
  let rows = [...getTrackingLinkStore()].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
  );
  if (gate.kind === 'eq') {
    rows = rows.filter((row) => row.affiliate_id === gate.id);
  } else if (gate.kind === 'in') {
    rows = rows.filter((row) => gate.ids.includes(row.affiliate_id));
  }
  if (options?.campaign_id) {
    rows = rows.filter((row) => row.campaign_id === options.campaign_id);
  }
  return { ok: true, value: rows };
}

export async function generateTrackingLink(
  input: unknown,
  actorId: string,
): Promise<ServiceResult<TrackingLinkRecord>> {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Payload must be an object.', status: 400 };
  }
  const data = input as Record<string, unknown>;
  const affiliate_id = String(data.affiliate_id ?? '').trim();
  const hidden = await assertAffiliateVisible(affiliate_id);
  if (hidden) return { ok: false, error: hidden, status: 404 };
  const campaign_id = String(data.campaign_id ?? '').trim();
  if (await anyCampaignHiddenFromActor([campaign_id])) {
    return { ok: false, error: 'Campaign not found.', status: 404 };
  }
  const lockedBase = await lookupLockedTrackingBase(campaign_id);
  const base_url = lockedBase ?? String(data.base_url ?? '').trim();
  const landing_page_id =
    data.landing_page_id == null || data.landing_page_id === ''
      ? null
      : String(data.landing_page_id).trim();

  const codes = await lookupPublicCodes(affiliate_id, campaign_id);
  // Tamper resistance: ignore any client-supplied override of identity via extra.
  const built = buildTrackingLink({
    base_url,
    affiliate_id,
    campaign_id,
    affiliate_code: codes.affiliate,
    campaign_code: codes.campaign,
    click_id: data.click_id == null ? null : String(data.click_id),
    sub1: data.sub1 == null ? null : String(data.sub1),
    sub2: data.sub2 == null ? null : String(data.sub2),
    sub3: data.sub3 == null ? null : String(data.sub3),
    sub4: data.sub4 == null ? null : String(data.sub4),
    sub5: data.sub5 == null ? null : String(data.sub5),
    source: data.source == null ? null : String(data.source),
    extra:
      data.extra && typeof data.extra === 'object'
        ? (data.extra as Record<string, string>)
        : undefined,
  });
  if (!built.ok) {
    return { ok: false, error: built.error, status: 400 };
  }

  const record: TrackingLinkRecord = {
    id: crypto.randomUUID(),
    affiliate_id,
    campaign_id,
    landing_page_id:
      landing_page_id && UUID_RE.test(landing_page_id) ? landing_page_id : null,
    base_url,
    generated_url: built.value.url,
    click_id: built.value.click_id,
    params: built.value.params,
    created_by: actorId,
    created_at: new Date().toISOString(),
  };

  if (hasServiceRoleConfigured()) {
    const persisted = await dbInsertTrackingLink(record);
    if (!persisted.ok) {
      return { ok: false, error: persisted.error, status: 500 };
    }
  } else {
    getTrackingLinkStore().unshift(record);
  }

  await writeAudit(actorId, 'tracking_link.generate', record.id, auditChangeMetadata(null, {
    affiliate_id,
    campaign_id,
    landing_page_id: record.landing_page_id,
    click_id: record.click_id,
    generated_url: record.generated_url,
  }));
  return { ok: true, value: record };
}
