/**
 * After a lead event is stored, resolve the Affluxa affiliate from the click id
 * and dispatch that affiliate's postbacks when the event and lead status match.
 * The CRM affiliate id on the payload is not used.
 */
import {
  POSTBACK_EVENTS,
  type LeadTracking,
  type PostbackConfig,
  type PostbackEvent,
  type PostbackLog,
  type PostbackMacroContext,
} from '@affluxa/shared';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { createServiceClient } from '@/lib/supabase/service';
import { dispatchPostback, listPostbackConfigs } from './postback-service';

export type ClickPostbackSource = {
  affiliate_id: string;
  campaign_id: string | null;
  subid?: string | null;
  subid1?: string | null;
  subid2?: string | null;
  subid3?: string | null;
};

export type LeadPostbackFireInput = {
  event_type: string;
  event_id: string;
  external_lead_id: string;
  status: string | null;
  click_id: string | null;
  payout?: number | null;
  currency?: string | null;
  occurred_at?: string | null;
  tracking?: LeadTracking | null;
};

export type LeadPostbackFireResult = {
  results: PostbackLog[];
  reason?: 'no_click' | 'click_not_found' | 'no_postbacks' | 'event_not_postback';
};

function isPostbackEvent(value: string): value is PostbackEvent {
  return (POSTBACK_EVENTS as readonly string[]).includes(value);
}

function text(value: unknown): string | null {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** CI4 often JSON-encodes a decimal column as "0.36". The lead stores that; the postback must too. */
function payoutAmount(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value.trim()) : Number.NaN;
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

function asTracking(value: unknown): LeadTracking | null {
  if (!value || typeof value !== 'object') return null;
  return value as LeadTracking;
}

/** Pull fire fields from either a lead sync body (`lead`) or a lifecycle event body. */
export function postbackFireInputFromPayload(
  parsed: unknown,
  fallback: { event_id?: unknown; external_lead_id?: unknown } = {},
): LeadPostbackFireInput | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const body = parsed as Record<string, unknown>;
  const lead = body.lead && typeof body.lead === 'object' ? (body.lead as Record<string, unknown>) : null;
  const tracking = asTracking(lead?.tracking ?? body.tracking);
  const event_type = text(body.event_type);
  const event_id = text(body.event_id) ?? text(fallback.event_id);
  const external_lead_id = text(lead?.external_lead_id) ?? text(body.external_lead_id) ?? text(fallback.external_lead_id);
  if (!event_type || !event_id || !external_lead_id) return null;
  const payout = payoutAmount(lead?.payout ?? body.payout);
  return {
    event_type,
    event_id,
    external_lead_id,
    status: text(lead?.status ?? body.status),
    click_id: text(tracking?.click_id),
    payout,
    currency: text(lead?.currency ?? body.currency),
    occurred_at: text(body.occurred_at),
    tracking,
  };
}

export async function lookupClickPostbackSource(clickId: string): Promise<ClickPostbackSource | null> {
  if (!hasServiceRoleConfigured()) return null;
  try {
    const { data, error } = await createServiceClient()
      .from('rotator_clicks')
      .select('affiliate_id, campaign_id, subid, subid1, subid2, subid3')
      .eq('click_id', clickId)
      .maybeSingle();
    if (error || !data || data.affiliate_id == null) return null;
    return {
      affiliate_id: String(data.affiliate_id),
      campaign_id: data.campaign_id == null ? null : String(data.campaign_id),
      subid: data.subid == null ? null : String(data.subid),
      subid1: data.subid1 == null ? null : String(data.subid1),
      subid2: data.subid2 == null ? null : String(data.subid2),
      subid3: data.subid3 == null ? null : String(data.subid3),
    };
  } catch {
    return null;
  }
}

function firstText(...values: Array<string | null | undefined>): string | null {
  for (const value of values) {
    const trimmed = text(value);
    if (trimmed) return trimmed;
  }
  return null;
}

function macroContext(input: LeadPostbackFireInput, click: ClickPostbackSource): PostbackMacroContext {
  const tracking = input.tracking ?? {};
  const occurredMs = input.occurred_at ? Date.parse(input.occurred_at) : Number.NaN;
  return {
    click_id: input.click_id,
    affiliate_id: click.affiliate_id,
    campaign_id: click.campaign_id,
    external_lead_id: input.external_lead_id,
    status: input.status,
    payout: input.payout ?? null,
    currency: input.currency,
    sub1: firstText(tracking.subid1, tracking.subid, click.subid1, click.subid),
    sub2: firstText(tracking.subid2, click.subid2),
    sub3: firstText(tracking.subid3, click.subid3),
    event_id: input.event_id,
    timestamp: Number.isFinite(occurredMs) ? String(Math.floor(occurredMs / 1000)) : null,
  };
}

function campaignMatches(config: Pick<PostbackConfig, 'campaign_id'>, click: ClickPostbackSource): boolean {
  return !config.campaign_id || config.campaign_id === click.campaign_id;
}

export async function fireLeadPostbacks(
  input: LeadPostbackFireInput,
  deps: {
    lookupClick?: (clickId: string) => Promise<ClickPostbackSource | null>;
    listConfigs?: (affiliateId: string) => Promise<PostbackConfig[]>;
    dispatch?: typeof dispatchPostback;
  } = {},
): Promise<LeadPostbackFireResult> {
  if (!isPostbackEvent(input.event_type)) return { results: [], reason: 'event_not_postback' };
  if (!input.click_id) return { results: [], reason: 'no_click' };

  const lookup = deps.lookupClick ?? lookupClickPostbackSource;
  const click = await lookup(input.click_id);
  if (!click) return { results: [], reason: 'click_not_found' };

  const list =
    deps.listConfigs ??
    (async (affiliateId: string) => {
      const listed = await listPostbackConfigs({ affiliate_id: affiliateId });
      return listed.ok ? listed.value : [];
    });
  const configs = (await list(click.affiliate_id)).filter((config) => campaignMatches(config, click));
  if (!configs.length) return { results: [], reason: 'no_postbacks' };

  const dispatch = deps.dispatch ?? dispatchPostback;
  const context = macroContext(input, click);
  const results: PostbackLog[] = [];
  for (const config of configs) {
    const dispatched = await dispatch({
      postback_config_id: config.id,
      event_type: input.event_type,
      event_id: input.event_id,
      external_lead_id: input.external_lead_id,
      context,
    });
    if (dispatched.ok) results.push(dispatched.value);
  }
  return { results };
}
