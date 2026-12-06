/**
 * CI4 → Affluxa lead ingestion webhook contract (M09).
 * Used by the admin Integrations webhook docs page and tests.
 */

export const CI4_INTEGRATION_BASE_PATH = '/api/v1/integration';
export const CI4_INTEGRATION_V2_BASE_PATH = '/api/v2/integration';

export type Ci4WebhookEndpoint = {
  method: 'GET' | 'POST' | 'PATCH';
  path: string;
  summary: string;
  bodyRequired: boolean;
};

export const CI4_WEBHOOK_ENDPOINTS: readonly Ci4WebhookEndpoint[] = [
  {
    method: 'GET',
    path: '/health',
    summary: 'Authenticated connectivity check (empty body).',
    bodyRequired: false,
  },
  {
    method: 'POST',
    path: '/leads',
    summary: 'Create or synchronize a full lead snapshot (primary CI4 webhook).',
    bodyRequired: true,
  },
  {
    method: 'PATCH',
    path: '/leads/{external_lead_id}',
    summary: 'Patch mapped lead fields; external_lead_id is the path parameter.',
    bodyRequired: true,
  },
  {
    method: 'POST',
    path: '/lead-events',
    summary: 'Submit a lifecycle event (accepted, sold, filtered, payout, etc.).',
    bodyRequired: true,
  },
  {
    method: 'GET',
    path: '/requests/{request_id}',
    summary: 'Lookup processing status for a previous X-Request-Id.',
    bodyRequired: false,
  },
] as const;

export type Ci4AuthHeader = {
  name: string;
  required: boolean;
  description: string;
  example: string;
};

export const CI4_AUTH_HEADERS: readonly Ci4AuthHeader[] = [
  {
    name: 'Content-Type',
    required: true,
    description: 'Must be application/json when a body is sent.',
    example: 'application/json',
  },
  {
    name: 'X-Integration-Key',
    required: true,
    description: 'Key ID issued in Admin → Integrations (starts with ik_).',
    example: 'ik_0123456789abcdef',
  },
  {
    name: 'X-Request-Timestamp',
    required: true,
    description: 'Unix epoch seconds (UTC). Clock skew tolerance is ±300 seconds.',
    example: '1732012800',
  },
  {
    name: 'X-Request-Id',
    required: true,
    description: 'Unique ID per HTTP attempt. Use a new value on each retry.',
    example: 'outbox_evt_abc_0',
  },
  {
    name: 'X-Signature',
    required: true,
    description:
      'hex(HMAC-SHA256(secret, `${timestamp}.${requestId}.${rawBody}`)). For GET with empty body, rawBody is "".',
    example: 'a1b2c3…',
  },
  {
    name: 'Idempotency-Key',
    required: false,
    description: 'Reuse across retries for the same business event (typically event_id).',
    example: 'evt_lead_123_sold',
  },
] as const;

export const CI4_AUTH_HEADERS_V2: readonly Ci4AuthHeader[] = [
  {
    name: 'Content-Type',
    required: true,
    description: 'Must be application/json when a body is sent.',
    example: 'application/json',
  },
  {
    name: 'Authorization',
    required: true,
    description:
      'Bearer token set to the integration secret issued in Admin (affluxa_sk_…). The same secret used for v1 HMAC.',
    example: 'Bearer affluxa_sk_…',
  },
  {
    name: 'X-Request-Timestamp',
    required: true,
    description: 'Unix epoch seconds (UTC). Clock skew tolerance is ±300 seconds.',
    example: '1732012800',
  },
  {
    name: 'X-Request-Id',
    required: false,
    description: 'When sent, a repeated id inside 900 seconds is rejected as a replay.',
    example: 'outbox_evt_abc_0',
  },
  {
    name: 'Idempotency-Key',
    required: false,
    description: 'Reuse across retries for the same business event (typically event_id).',
    example: 'evt_lead_123_sold',
  },
] as const;

/** Canonical POST /leads example payload for CI4 outbox delivery. */
export const CI4_LEAD_SYNC_PAYLOAD_EXAMPLE = {
  event_id: 'evt_ci4_lead_1001_created',
  event_type: 'lead.created',
  occurred_at: '2026-11-19T09:00:00.000Z',
  lead: {
    external_lead_id: 'ci4-lead-1001',
    campaign_id: 'camp_demo',
    affiliate_id: 'aff_demo',
    status: 'created',
    region: 'APAC',
    country: 'IN',
    payout: 25.5,
    currency: 'USD',
    filter_reason: null,
    created_at: '2026-11-19T09:00:00.000Z',
    accepted_at: null,
    sold_at: null,
    tracking: {
      click_id: 'clk_abc',
      rotator_id: 'rot_1',
      destination_id: 'dest_1',
      landing_page_id: 'lp_1',
      subid: 'pub1',
      subid1: null,
      subid2: null,
      subid3: null,
    },
    fields: {
      first_name: 'Ada',
      phone: '+919876543210',
      email: 'ada@example.com',
    },
    metadata: {
      source: 'ci4',
      outbox_id: 42,
    },
  },
} as const;

/** Canonical POST /lead-events example (sold). */
export const CI4_LEAD_EVENT_PAYLOAD_EXAMPLE = {
  event_id: 'evt_ci4_lead_1001_sold',
  event_type: 'lead.sold',
  occurred_at: '2026-11-19T09:05:00.000Z',
  external_lead_id: 'ci4-lead-1001',
  status: 'sold',
  payout: 25.5,
  currency: 'USD',
  tracking: {
    click_id: 'clk_abc',
    rotator_id: 'rot_1',
    destination_id: 'dest_1',
  },
  metadata: {
    buyer: 'buyer_x',
  },
} as const;

export const CI4_LEAD_PAYLOAD_FIELDS: readonly {
  path: string;
  type: string;
  required: boolean;
  notes: string;
}[] = [
  { path: 'event_id', type: 'string', required: true, notes: 'Stable business event id (idempotent).' },
  {
    path: 'event_type',
    type: 'enum',
    required: true,
    notes:
      'lead.created | lead.status_changed | lead.accepted | lead.sold | lead.filtered | lead.payout_updated | lead.corrected',
  },
  { path: 'occurred_at', type: 'ISO-8601', required: true, notes: 'When the event happened in CI4.' },
  { path: 'lead.external_lead_id', type: 'string', required: true, notes: 'CI4 lead primary key / external id.' },
  {
    path: 'lead.status',
    type: 'enum',
    required: true,
    notes: 'created | accepted | filtered | sold | rejected | corrected',
  },
  { path: 'lead.campaign_id', type: 'string', required: false, notes: 'Mapped Affluxa campaign id when known.' },
  { path: 'lead.affiliate_id', type: 'string', required: false, notes: 'Mapped Affluxa affiliate id when known.' },
  { path: 'lead.payout', type: 'number', required: false, notes: 'Non-negative; currency ISO-4217 when set.' },
  { path: 'lead.currency', type: 'string', required: false, notes: '3-letter code, e.g. USD.' },
  { path: 'lead.tracking.*', type: 'object', required: false, notes: 'click_id, rotator_id, destination_id, landing_page_id, subid…' },
  { path: 'lead.fields', type: 'object', required: false, notes: 'Dynamic scalar lead fields (mapped via Integrations).' },
  { path: 'lead.metadata', type: 'object', required: false, notes: 'Opaque CI4 metadata; stored, not shown to affiliates.' },
] as const;

/** Env bag for the public CI4 webhook base URL (tests may pass a partial object). */
export type Ci4WebhookEnv = Readonly<Record<string, string | undefined>>;

export function resolveCi4WebhookBaseUrl(
  env: Ci4WebhookEnv = process.env,
  fallbackOrigin = 'http://127.0.0.1:3000',
): string {
  const raw =
    env.AFFLUXA_PUBLIC_APP_URL?.trim() ||
    env.NEXT_PUBLIC_APP_URL?.trim() ||
    fallbackOrigin;
  return `${raw.replace(/\/$/, '')}${CI4_INTEGRATION_BASE_PATH}`;
}

export function resolveCi4WebhookV2BaseUrl(
  env: Ci4WebhookEnv = process.env,
  fallbackOrigin = 'http://127.0.0.1:3000',
): string {
  const v1 = resolveCi4WebhookBaseUrl(env, fallbackOrigin);
  if (v1.endsWith(CI4_INTEGRATION_BASE_PATH)) {
    return `${v1.slice(0, -CI4_INTEGRATION_BASE_PATH.length)}${CI4_INTEGRATION_V2_BASE_PATH}`;
  }
  return v1;
}

export function ci4WebhookV2BaseFromV1(v1Base: string): string {
  if (v1Base.endsWith(CI4_INTEGRATION_BASE_PATH)) {
    return `${v1Base.slice(0, -CI4_INTEGRATION_BASE_PATH.length)}${CI4_INTEGRATION_V2_BASE_PATH}`;
  }
  return v1Base;
}

export function buildCi4PhpSnippet(baseUrl: string): string {
  return `<?php
// CI4 → Affluxa lead sync (POST ${baseUrl}/leads)
$baseUrl = '${baseUrl}';
$keyId   = getenv('AFFLUXA_INTEGRATION_KEY_ID');   // ik_…
$secret  = getenv('AFFLUXA_INTEGRATION_SECRET');  // affluxa_sk_… (never commit)

$payload = [
  'event_id'    => 'evt_ci4_lead_1001_created',
  'event_type'  => 'lead.created',
  'occurred_at' => gmdate('c'),
  'lead' => [
    'external_lead_id' => 'ci4-lead-1001',
    'status'           => 'created',
    'campaign_id'      => 'camp_demo',
    'affiliate_id'     => 'aff_demo',
    'payout'           => 25.50,
    'currency'         => 'USD',
    'fields'           => ['phone' => '+919876543210'],
    'tracking'         => ['click_id' => 'clk_abc'],
    'metadata'         => ['source' => 'ci4'],
  ],
];

$rawBody    = json_encode($payload, JSON_UNESCAPED_SLASHES);
$timestamp  = (string) time();
$requestId  = 'outbox_' . $payload['event_id'] . '_0';
$signature  = hash_hmac('sha256', $timestamp . '.' . $requestId . '.' . $rawBody, $secret);

$ch = curl_init($baseUrl . '/leads');
curl_setopt_array($ch, [
  CURLOPT_POST => true,
  CURLOPT_HTTPHEADER => [
    'Content-Type: application/json',
    'X-Integration-Key: ' . $keyId,
    'X-Request-Timestamp: ' . $timestamp,
    'X-Request-Id: ' . $requestId,
    'X-Signature: ' . $signature,
    'Idempotency-Key: ' . $payload['event_id'],
  ],
  CURLOPT_POSTFIELDS => $rawBody,
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_TIMEOUT => 15,
]);
$response = curl_exec($ch);
$status   = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);
// On non-2xx: keep CI4 lead accepted; retry via outbox. Never roll back acceptance.
`;
}

export function buildCi4BearerPhpSnippet(baseUrl: string): string {
  return `<?php
// CI4 → Affluxa lead sync v2 (POST ${baseUrl}/leads)
// Same JSON body as v1. Auth is the integration secret plus a unix timestamp.
$baseUrl = '${baseUrl}';
$secret  = getenv('AFFLUXA_INTEGRATION_SECRET'); // affluxa_sk_… (never commit)

$payload = [
  'event_id'    => 'evt_ci4_lead_1001_created',
  'event_type'  => 'lead.created',
  'occurred_at' => gmdate('c'),
  'lead' => [
    'external_lead_id' => 'ci4-lead-1001',
    'status'           => 'created',
    'campaign_id'      => 'camp_demo',
    'affiliate_id'     => 'aff_demo',
    'payout'           => 25.50,
    'currency'         => 'USD',
    'fields'           => ['phone' => '+919876543210'],
    'tracking'         => ['click_id' => 'clk_abc'],
    'metadata'         => ['source' => 'ci4'],
  ],
];

$rawBody   = json_encode($payload, JSON_UNESCAPED_SLASHES);
$timestamp = (string) time();

$ch = curl_init($baseUrl . '/leads');
curl_setopt_array($ch, [
  CURLOPT_POST => true,
  CURLOPT_HTTPHEADER => [
    'Content-Type: application/json',
    'Authorization: Bearer ' . $secret,
    'X-Request-Timestamp: ' . $timestamp,
    'Idempotency-Key: ' . $payload['event_id'],
  ],
  CURLOPT_POSTFIELDS => $rawBody,
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_TIMEOUT => 15,
]);
$response = curl_exec($ch);
$status   = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);
// On non-2xx: keep CI4 lead accepted; retry via outbox. Never roll back acceptance.
`;
}
