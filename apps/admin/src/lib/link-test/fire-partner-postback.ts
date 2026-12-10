import {
  POSTBACK_EVENTS,
  type PostbackEvent,
  type PostbackLog,
} from '@affluxa/shared';
import { dispatchPostback, listPostbackConfigs } from '@/lib/postbacks/postback-service';
import { postbackContextFromInbound, type InboundTracking } from './follow-partner-link';

export type CapturedFireInput = {
  postback_config_id: string;
  affiliate_id: string;
  campaign_id: string | null;
  affluxa_click_id: string;
  subid: string | null;
  subid1: string | null;
  subid2: string | null;
  subid3: string | null;
  event_type: string;
  status: string | null;
  payout: number | null;
  currency: string | null;
};

export type CapturedFireResult =
  | {
      ok: true;
      outcome: PostbackLog['outcome'];
      response_status: number | null;
      latency_ms: number | null;
      error_message: string | null;
      request_url_redacted: string;
      event_id: string;
    }
  | { ok: false; error: string };

function inboundFromFire(input: CapturedFireInput): InboundTracking {
  return {
    href: '',
    slug: '',
    affiliate_ref: input.affiliate_id,
    campaign_ref: input.campaign_id,
    subid: input.subid,
    subid1: input.subid1,
    subid2: input.subid2,
    subid3: input.subid3,
    source: null,
    params: [],
  };
}

export async function fireCapturedPostback(
  input: CapturedFireInput,
  deps: {
    list?: (affiliateId: string) => Promise<{ id: string }[]>;
    dispatch?: typeof dispatchPostback;
  } = {},
): Promise<CapturedFireResult> {
  if (!input.affiliate_id) return { ok: false, error: 'This click is not tied to a partner.' };
  if (!input.postback_config_id) return { ok: false, error: 'Choose a postback.' };
  if (!(POSTBACK_EVENTS as readonly string[]).includes(input.event_type)) {
    return { ok: false, error: 'Choose an event this postback listens for.' };
  }

  const list =
    deps.list ??
    (async (affiliateId: string) => {
      const listed = await listPostbackConfigs({ affiliate_id: affiliateId });
      return listed.ok ? listed.value : [];
    });
  const configs = await list(input.affiliate_id);
  if (!configs.some((config) => config.id === input.postback_config_id)) {
    return { ok: false, error: 'That postback is not set up for this partner.' };
  }

  const event_id = `test_${crypto.randomUUID()}`;
  const external_lead_id = `test-${event_id.slice(5, 13)}`;
  const context = postbackContextFromInbound(inboundFromFire(input), {
    affluxaClickId: input.affluxa_click_id,
    affiliateId: input.affiliate_id,
    campaignId: input.campaign_id,
    eventId: event_id,
    externalLeadId: external_lead_id,
    status: input.status,
    payout: input.payout,
    currency: input.currency,
  });
  const dispatch = deps.dispatch ?? dispatchPostback;
  const dispatched = await dispatch({
    postback_config_id: input.postback_config_id,
    event_type: input.event_type as PostbackEvent,
    event_id,
    external_lead_id,
    context,
  });
  if (!dispatched.ok) return { ok: false, error: dispatched.error };
  return {
    ok: true,
    outcome: dispatched.value.outcome,
    response_status: dispatched.value.response_status,
    latency_ms: dispatched.value.latency_ms,
    error_message: dispatched.value.error_message,
    request_url_redacted: dispatched.value.request_url_redacted,
    event_id,
  };
}
