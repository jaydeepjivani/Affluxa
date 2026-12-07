import type { PostbackConfig, PostbackLog } from '@affluxa/shared';

/** Shared fixtures for the postbacks screen tests (not a route). */

export const AFF = '11111111-1111-4111-8111-111111111111';
export const CAMP = '22222222-2222-4222-8222-222222222222';
export const SECRET = 'super-secret-value-123';

export const config: PostbackConfig & { secret_value?: string } = {
  id: '33333333-3333-4333-8333-333333333333',
  affiliate_id: AFF,
  campaign_id: CAMP,
  name: 'Voluum · Sold',
  status: 'active',
  url_template: 'https://track.example.com/pb?cid={click_id}&payout={payout}',
  fire_on: ['lead.sold', 'lead.payout_updated'],
  fire_on_status: ['sold'],
  http_method: 'GET',
  secret_header_name: 'X-NW-Signature',
  has_secret: true,
  created_at: '2026-11-19T09:00:00.000Z',
  updated_at: '2026-11-19T09:00:00.000Z',
  // Defence in depth: even if a secret slipped into the row, it must not render.
  secret_value: SECRET,
};

export const paused: PostbackConfig = {
  ...config,
  id: '44444444-4444-4444-8444-444444444444',
  name: 'Staging · Accepted',
  campaign_id: null,
  status: 'disabled',
  fire_on: ['lead.accepted'],
  fire_on_status: [],
  secret_header_name: null,
  has_secret: false,
};

export const log = (over: Partial<PostbackLog> = {}): PostbackLog => ({
  id: 'log-1',
  postback_config_id: config.id,
  affiliate_id: AFF,
  event_id: 'evt_884213_1',
  event_type: 'lead.sold',
  external_lead_id: 'CI4-L-884213',
  attempt: 1,
  idempotency_key: 'idem-key-1',
  request_url_redacted: 'https://track.example.com/pb?cid=ck_1&payout=24.5',
  request_method: 'GET',
  response_status: 200,
  response_body_redacted: '{"ok":true}',
  latency_ms: 212,
  outcome: 'success',
  error_message: null,
  created_at: '2026-11-19T08:44:00.000Z',
  ...over,
});

export const logs = [
  log(),
  log({ id: 'log-2', event_id: 'evt_884213_2', outcome: 'failed', response_status: 503, error_message: 'HTTP 503', latency_ms: 5012 }),
  log({
    id: 'log-3',
    event_id: 'evt_77_1',
    postback_config_id: paused.id,
    event_type: 'lead.accepted',
    outcome: 'skipped',
    response_status: null,
    error_message: 'disabled',
    latency_ms: null,
  }),
];

export const shell = {
  user: { name: 'Sam de Vries', email: 'sam@example.com' },
  company: { name: 'Northwind Media', detail: '1 active campaign · EUR' },
  brand: 'Affluxa',
  greeting: 'Good morning, Sam',
};
