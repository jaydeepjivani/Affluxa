import {
  authenticateIntegrationBearer,
  authenticateIntegrationRequest,
  hashIntegrationSecret,
  INTEGRATION_REPLAY_TTL_SECONDS,
  safeEqualHex,
  type IntegrationAuthMode,
} from './integration-auth';
import {
  applyFieldMappings,
  DEFAULT_IDENTITY_MAPPING,
  type MappingConfig,
} from './integration-mapping';
import {
  validateLeadLifecycleEventPayload,
  validateLeadPatchPayload,
  validateLeadSyncPayload,
  type LeadLifecycleEventPayload,
  type LeadSyncPayload,
} from './integration-payload';
import { redactForIntegrationLog } from './integration-redaction';
import {
  eventEnqueuesWhatsApp,
  eventIncrementsAcceptedCap,
  eventUpdatesPayout,
  shouldApplyEvent,
  statusFromEventType,
  type LeadEventType,
  type LeadProjection,
  type LeadStatus,
  type LeadTracking,
} from './lead-projection';
import { isClientIpAllowed, type IntegrationRecord } from './integrations';

export type IntegrationKeyMaterial = {
  key_id: string;
  integration_id: string;
  secret: string;
  status: 'active' | 'revoked' | 'rotated';
};

export type StoredEvent = {
  integration_id: string;
  event_id: string;
  event_type: LeadEventType;
  external_lead_id: string;
  occurred_at: string;
  received_at: string;
  payload_redacted: unknown;
  side_effects: {
    accepted_cap?: 'counted' | 'duplicate' | 'skipped';
    whatsapp?: 'queued' | 'duplicate' | 'skipped';
    payout?: 'updated' | 'skipped';
  };
};

export type RequestLogRecord = {
  id: string;
  integration_id: string;
  request_id: string;
  method: string;
  path: string;
  status_code: number;
  outcome: 'success' | 'duplicate' | 'rejected' | 'error';
  error_code: string | null;
  duration_ms: number;
  received_at: string;
  metadata_redacted: unknown;
};

export type DownstreamResult = {
  accepted_cap: 'counted' | 'duplicate' | 'skipped';
  whatsapp: 'queued' | 'duplicate' | 'skipped';
  payout: 'updated' | 'skipped';
};

export interface IntegrationIngestStore {
  getKeyByKeyId(keyId: string): Promise<IntegrationKeyMaterial | null>;
  getKeyBySecretHash(secretHash: string): Promise<IntegrationKeyMaterial | null>;
  getIntegration(integrationId: string): Promise<IntegrationRecord | null>;
  getMappingConfig(integrationId: string): Promise<MappingConfig>;
  hasReplay(integrationId: string, requestId: string): Promise<boolean>;
  recordReplay(
    integrationId: string,
    requestId: string,
    ttlSeconds?: number,
  ): Promise<void>;
  findEvent(integrationId: string, eventId: string): Promise<StoredEvent | null>;
  saveEvent(event: StoredEvent): Promise<'created' | 'duplicate'>;
  findLead(
    integrationId: string,
    externalLeadId: string,
  ): Promise<LeadProjection | null>;
  /**
   * Affluxa campaign and affiliate recorded on the rotator click.
   * CI4's own ids stay in the external columns and are not written here.
   */
  resolveClickAttribution?(
    clickId: string,
  ): Promise<{ campaign_id: string | null; affiliate_id: string | null } | null>;
  upsertLead(lead: LeadProjection): Promise<LeadProjection>;
  appendStatusHistory(entry: {
    lead_id: string;
    integration_id: string;
    event_id: string;
    from_status: LeadStatus | null;
    to_status: LeadStatus;
    occurred_at: string;
  }): Promise<void>;
  appendPayoutHistory(entry: {
    lead_id: string;
    integration_id: string;
    event_id: string;
    payout: number;
    currency: string | null;
    occurred_at: string;
  }): Promise<void>;
  appendFilterLog(entry: {
    lead_id: string;
    integration_id: string;
    event_id: string;
    filter_reason: string;
    occurred_at: string;
    metadata?: Record<string, unknown>;
  }): Promise<void>;
  applyAcceptedCap(input: {
    integration_id: string;
    event_id: string;
    external_lead_id: string;
    tracking: LeadTracking;
  }): Promise<'counted' | 'duplicate' | 'skipped'>;
  enqueueSoldWhatsApp(input: {
    integration_id: string;
    event_id: string;
    external_lead_id: string;
    lead_id: string;
    affiliate_id?: string | null;
    campaign_id?: string | null;
  }): Promise<'queued' | 'duplicate' | 'skipped'>;
  recordRequestLog(log: RequestLogRecord): Promise<void>;
  getRequestLog(
    integrationId: string,
    requestId: string,
  ): Promise<RequestLogRecord | null>;
  newId(): string;
  nowIso(): string;
}

export type IngestHttpResult = {
  status: number;
  body: Record<string, unknown>;
};

function mergeTracking(a: LeadTracking, b: LeadTracking): LeadTracking {
  return { ...a, ...Object.fromEntries(Object.entries(b).filter(([, v]) => v != null && v !== '')) };
}

const AFFLUXA_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function asAffluxaId(value: string | null | undefined): string | null {
  if (!value) return null;
  const id = value.trim();
  return AFFLUXA_ID.test(id) ? id : null;
}

/**
 * Persist a lead after copying Affluxa campaign_id and affiliate_id from the
 * click. Existing ids are kept. A CRM id that landed on those columns is ignored.
 */
async function saveLead(
  store: IntegrationIngestStore,
  lead: LeadProjection,
): Promise<LeadProjection> {
  let campaign_id = asAffluxaId(lead.campaign_id);
  let affiliate_id = asAffluxaId(lead.affiliate_id);
  const clickId = String(lead.tracking?.click_id ?? '').trim();
  if (clickId && store.resolveClickAttribution && (!campaign_id || !affiliate_id)) {
    const resolved = await store.resolveClickAttribution(clickId);
    if (resolved) {
      campaign_id = campaign_id ?? asAffluxaId(resolved.campaign_id);
      affiliate_id = affiliate_id ?? asAffluxaId(resolved.affiliate_id);
    }
  }
  return store.upsertLead({ ...lead, campaign_id, affiliate_id });
}

function buildLeadFromSync(
  store: IntegrationIngestStore,
  integrationId: string,
  payload: LeadSyncPayload,
  existing: LeadProjection | null,
): LeadProjection {
  const now = store.nowIso();
  return {
    id: existing?.id ?? store.newId(),
    integration_id: integrationId,
    external_lead_id: payload.lead.external_lead_id,
    campaign_external_id: payload.lead.campaign_id,
    affiliate_external_id: payload.lead.affiliate_id,
    campaign_id: existing?.campaign_id ?? null,
    affiliate_id: existing?.affiliate_id ?? null,
    status: payload.lead.status,
    region: payload.lead.region,
    country: payload.lead.country,
    payout: payload.lead.payout,
    currency: payload.lead.currency,
    filter_reason: payload.lead.filter_reason,
    tracking: mergeTracking(existing?.tracking ?? {}, payload.lead.tracking),
    fields: { ...(existing?.fields ?? {}), ...payload.lead.fields },
    metadata: { ...(existing?.metadata ?? {}), ...payload.lead.metadata },
    source_occurred_at: payload.lead.created_at ?? payload.occurred_at,
    accepted_at:
      payload.lead.accepted_at ??
      (payload.lead.status === 'accepted' ? payload.occurred_at : existing?.accepted_at ?? null),
    sold_at:
      payload.lead.sold_at ??
      (payload.lead.status === 'sold' ? payload.occurred_at : existing?.sold_at ?? null),
    last_event_id: payload.event_id,
    last_event_occurred_at: payload.occurred_at,
    created_at: existing?.created_at ?? now,
    updated_at: now,
  };
}

async function applyDownstream(
  store: IntegrationIngestStore,
  integrationId: string,
  eventType: LeadEventType,
  lead: LeadProjection,
  eventId: string,
): Promise<DownstreamResult> {
  const result: DownstreamResult = {
    accepted_cap: 'skipped',
    whatsapp: 'skipped',
    payout: 'skipped',
  };

  if (eventIncrementsAcceptedCap(eventType)) {
    result.accepted_cap = await store.applyAcceptedCap({
      integration_id: integrationId,
      event_id: eventId,
      external_lead_id: lead.external_lead_id,
      tracking: lead.tracking,
    });
  }

  if (eventEnqueuesWhatsApp(eventType)) {
    result.whatsapp = await store.enqueueSoldWhatsApp({
      integration_id: integrationId,
      event_id: eventId,
      external_lead_id: lead.external_lead_id,
      lead_id: lead.id,
      affiliate_id: lead.affiliate_id,
      campaign_id: lead.campaign_id,
    });
  }

  if (eventUpdatesPayout(eventType) && lead.payout != null) {
    await store.appendPayoutHistory({
      lead_id: lead.id,
      integration_id: integrationId,
      event_id: eventId,
      payout: lead.payout,
      currency: lead.currency,
      occurred_at: lead.last_event_occurred_at ?? store.nowIso(),
    });
    result.payout = 'updated';
  }

  // Record immutable filter reasons only while the projection is filtered.
  if (lead.status === 'filtered' && lead.filter_reason) {
    await store.appendFilterLog({
      lead_id: lead.id,
      integration_id: integrationId,
      event_id: eventId,
      filter_reason: lead.filter_reason,
      occurred_at: lead.last_event_occurred_at ?? store.nowIso(),
      metadata: { event_type: eventType },
    });
  }

  return result;
}

function integrationLogPath(authMode: IntegrationAuthMode | undefined, suffix: string): string {
  const version = authMode === 'bearer' ? 'v2' : 'v1';
  return `/${version}/integration${suffix}`;
}

async function authorizeBearerRequest(
  store: IntegrationIngestStore,
  input: {
    headers: Headers | Record<string, string | null | undefined>;
    clientIp?: string | null;
  },
): Promise<
  | {
      ok: true;
      integration: IntegrationRecord;
      keyId: string;
      requestId: string;
    }
  | { ok: false; result: IngestHttpResult }
> {
  const parsed = authenticateIntegrationBearer({ headers: input.headers });
  if (!parsed.ok) {
    return { ok: false, result: { status: parsed.status, body: { error: parsed.error } } };
  }

  const presentedHash = hashIntegrationSecret(parsed.token);
  const key = await store.getKeyBySecretHash(presentedHash);
  const secretMatches = key
    ? safeEqualHex(presentedHash, hashIntegrationSecret(key.secret))
    : false;
  if (!key || !secretMatches || key.status !== 'active') {
    return {
      ok: false,
      result: { status: 401, body: { error: 'Invalid or revoked integration key.' } },
    };
  }

  const integration = await store.getIntegration(key.integration_id);
  if (!integration || integration.status !== 'active') {
    return {
      ok: false,
      result: { status: 403, body: { error: 'Integration is inactive.' } },
    };
  }

  if (parsed.requestId) {
    const alreadySeen = await store.hasReplay(key.integration_id, parsed.requestId);
    if (alreadySeen) {
      return {
        ok: false,
        result: { status: 401, body: { error: 'Replay detected for request ID.' } },
      };
    }
  }

  if (!isClientIpAllowed(input.clientIp ?? null, integration.ip_allowlist)) {
    return {
      ok: false,
      result: { status: 403, body: { error: 'Client IP not allowlisted.' } },
    };
  }

  if (parsed.requestId) {
    await store.recordReplay(
      integration.id,
      parsed.requestId,
      INTEGRATION_REPLAY_TTL_SECONDS,
    );
  }

  return {
    ok: true,
    integration,
    keyId: key.key_id,
    requestId: parsed.requestId || `v2_${store.newId()}`,
  };
}

async function authorizeRequest(
  store: IntegrationIngestStore,
  input: {
    headers: Headers | Record<string, string | null | undefined>;
    rawBody: string;
    clientIp?: string | null;
    authMode?: IntegrationAuthMode;
  },
): Promise<
  | {
      ok: true;
      integration: IntegrationRecord;
      keyId: string;
      requestId: string;
    }
  | { ok: false; result: IngestHttpResult }
> {
  if (input.authMode === 'bearer') {
    return authorizeBearerRequest(store, input);
  }

  const headers =
    typeof (input.headers as Headers).get === 'function'
      ? input.headers
      : input.headers;
  const keyIdHeader =
    typeof (headers as Headers).get === 'function'
      ? (headers as Headers).get('x-integration-key')
      : (headers as Record<string, string | null | undefined>)['x-integration-key'] ??
        (headers as Record<string, string | null | undefined>)['X-Integration-Key'];

  const key = keyIdHeader ? await store.getKeyByKeyId(String(keyIdHeader).trim()) : null;
  const integration = key ? await store.getIntegration(key.integration_id) : null;
  const alreadySeen = key
    ? await store.hasReplay(
        key.integration_id,
        String(
          typeof (headers as Headers).get === 'function'
            ? (headers as Headers).get('x-request-id')
            : (headers as Record<string, string | null | undefined>)['x-request-id'] ??
                (headers as Record<string, string | null | undefined>)['X-Request-Id'] ??
                '',
        ).trim(),
      )
    : false;

  const auth = authenticateIntegrationRequest({
    headers: input.headers,
    rawBody: input.rawBody,
    secret: key?.status === 'active' ? key.secret : null,
    keyActive: key?.status === 'active',
    integrationActive: integration?.status === 'active',
    alreadySeenRequestId: alreadySeen,
  });

  if (!auth.ok) {
    return {
      ok: false,
      result: { status: auth.status, body: { error: auth.error } },
    };
  }

  if (!integration || !key) {
    return {
      ok: false,
      result: { status: 401, body: { error: 'Invalid or revoked integration key.' } },
    };
  }

  if (!isClientIpAllowed(input.clientIp ?? null, integration.ip_allowlist)) {
    return {
      ok: false,
      result: { status: 403, body: { error: 'Client IP not allowlisted.' } },
    };
  }

  await store.recordReplay(
    integration.id,
    auth.requestId,
    INTEGRATION_REPLAY_TTL_SECONDS,
  );

  return {
    ok: true,
    integration,
    keyId: auth.keyId,
    requestId: auth.requestId,
  };
}

async function finalizeLog(
  store: IntegrationIngestStore,
  input: {
    integrationId: string;
    requestId: string;
    method: string;
    path: string;
    status: number;
    outcome: RequestLogRecord['outcome'];
    errorCode?: string | null;
    startedAt: number;
    metadata?: unknown;
  },
): Promise<void> {
  await store.recordRequestLog({
    id: store.newId(),
    integration_id: input.integrationId,
    request_id: input.requestId,
    method: input.method,
    path: input.path,
    status_code: input.status,
    outcome: input.outcome,
    error_code: input.errorCode ?? null,
    duration_ms: Date.now() - input.startedAt,
    received_at: store.nowIso(),
    metadata_redacted: redactForIntegrationLog(input.metadata ?? {}),
  });
}

export async function handleIntegrationHealth(
  store: IntegrationIngestStore,
  input: {
    headers: Headers | Record<string, string | null | undefined>;
    rawBody?: string;
    clientIp?: string | null;
    authMode?: IntegrationAuthMode;
  },
): Promise<IngestHttpResult> {
  const startedAt = Date.now();
  const auth = await authorizeRequest(store, {
    headers: input.headers,
    rawBody: input.rawBody ?? '',
    clientIp: input.clientIp,
    authMode: input.authMode,
  });
  if (!auth.ok) return auth.result;

  const body = {
    status: 'ok',
    integration: auth.integration.slug,
    time: store.nowIso(),
  };
  await finalizeLog(store, {
    integrationId: auth.integration.id,
    requestId: auth.requestId,
    method: 'GET',
    path: integrationLogPath(input.authMode, '/health'),
    status: 200,
    outcome: 'success',
    startedAt,
  });
  return { status: 200, body };
}

export async function handleLeadSync(
  store: IntegrationIngestStore,
  input: {
    headers: Headers | Record<string, string | null | undefined>;
    rawBody: string;
    parsedBody: unknown;
    clientIp?: string | null;
    authMode?: IntegrationAuthMode;
  },
): Promise<IngestHttpResult> {
  const startedAt = Date.now();
  const auth = await authorizeRequest(store, input);
  if (!auth.ok) return auth.result;

  const validated = validateLeadSyncPayload(input.parsedBody);
  if (!validated.ok) {
    await finalizeLog(store, {
      integrationId: auth.integration.id,
      requestId: auth.requestId,
      method: 'POST',
      path: integrationLogPath(input.authMode, '/leads'),
      status: 422,
      outcome: 'rejected',
      errorCode: 'VALIDATION',
      startedAt,
      metadata: { error: validated.error, fields: validated.fields },
    });
    return {
      status: 422,
      body: { error: validated.error, fields: validated.fields ?? [] },
    };
  }

  const mapping = await store.getMappingConfig(auth.integration.id);
  const mapped = applyFieldMappings(
    { ...validated.value, lead: validated.value.lead },
    mapping.field_mappings.length ? mapping : DEFAULT_IDENTITY_MAPPING,
  );
  if (!mapped.ok) {
    await finalizeLog(store, {
      integrationId: auth.integration.id,
      requestId: auth.requestId,
      method: 'POST',
      path: integrationLogPath(input.authMode, '/leads'),
      status: 422,
      outcome: 'rejected',
      errorCode: 'MAPPING',
      startedAt,
      metadata: { error: mapped.error },
    });
    return { status: 422, body: { error: mapped.error } };
  }

  // Overlay mapped canonical fields onto the validated lead snapshot.
  const mappedLead = mapped.value;
  if (mappedLead.external_lead_id != null) {
    validated.value.lead.external_lead_id = String(mappedLead.external_lead_id);
  }
  if (mappedLead.campaign_id !== undefined) {
    validated.value.lead.campaign_id =
      mappedLead.campaign_id == null ? null : String(mappedLead.campaign_id);
  }
  if (mappedLead.affiliate_id !== undefined) {
    validated.value.lead.affiliate_id =
      mappedLead.affiliate_id == null ? null : String(mappedLead.affiliate_id);
  }
  if (typeof mappedLead.status === 'string') {
    const statusCheck = statusFromEventType('lead.status_changed', String(mappedLead.status));
    if (statusCheck) validated.value.lead.status = statusCheck;
  }
  if (mappedLead.region !== undefined) {
    validated.value.lead.region =
      mappedLead.region == null ? null : String(mappedLead.region);
  }
  if (mappedLead.country !== undefined) {
    validated.value.lead.country =
      mappedLead.country == null ? null : String(mappedLead.country);
  }
  if (typeof mappedLead.payout === 'number') {
    validated.value.lead.payout = mappedLead.payout;
  }
  if (mappedLead.currency !== undefined) {
    validated.value.lead.currency =
      mappedLead.currency == null ? null : String(mappedLead.currency);
  }
  if (mappedLead.tracking && typeof mappedLead.tracking === 'object') {
    validated.value.lead.tracking = mergeTracking(
      validated.value.lead.tracking,
      mappedLead.tracking as LeadTracking,
    );
  }
  if (mappedLead.fields && typeof mappedLead.fields === 'object') {
    validated.value.lead.fields = {
      ...validated.value.lead.fields,
      ...(mappedLead.fields as Record<string, unknown>),
    };
  }
  if (mappedLead.metadata && typeof mappedLead.metadata === 'object') {
    validated.value.lead.metadata = {
      ...validated.value.lead.metadata,
      ...(mappedLead.metadata as Record<string, unknown>),
    };
  }

  const existingEvent = await store.findEvent(
    auth.integration.id,
    validated.value.event_id,
  );
  if (existingEvent) {
    const existingLead = await store.findLead(
      auth.integration.id,
      validated.value.lead.external_lead_id,
    );
    await finalizeLog(store, {
      integrationId: auth.integration.id,
      requestId: auth.requestId,
      method: 'POST',
      path: integrationLogPath(input.authMode, '/leads'),
      status: 200,
      outcome: 'duplicate',
      startedAt,
      metadata: { event_id: validated.value.event_id },
    });
    return {
      status: 200,
      body: {
        action: 'duplicate',
        event_id: validated.value.event_id,
        external_lead_id: validated.value.lead.external_lead_id,
        lead_id: existingLead?.id ?? null,
      },
    };
  }

  const existing = await store.findLead(
    auth.integration.id,
    validated.value.lead.external_lead_id,
  );
  const decision = shouldApplyEvent({
    currentOccurredAt: existing?.last_event_occurred_at ?? null,
    currentEventId: existing?.last_event_id ?? null,
    currentStatus: existing?.status ?? 'created',
    incomingOccurredAt: validated.value.occurred_at,
    incomingEventId: validated.value.event_id,
    incomingStatus: validated.value.lead.status,
    forceCorrection: validated.value.event_type === 'lead.corrected',
  });

  let lead = existing;
  let action: 'created' | 'updated' | 'stale_ignored' = existing ? 'updated' : 'created';
  if (decision === 'stale') {
    action = 'stale_ignored';
  } else {
    lead = buildLeadFromSync(store, auth.integration.id, validated.value, existing);
    lead = await saveLead(store, lead);
    if (existing && existing.status !== lead.status) {
      await store.appendStatusHistory({
        lead_id: lead.id,
        integration_id: auth.integration.id,
        event_id: validated.value.event_id,
        from_status: existing.status,
        to_status: lead.status,
        occurred_at: validated.value.occurred_at,
      });
    } else if (!existing) {
      await store.appendStatusHistory({
        lead_id: lead.id,
        integration_id: auth.integration.id,
        event_id: validated.value.event_id,
        from_status: null,
        to_status: lead.status,
        occurred_at: validated.value.occurred_at,
      });
    }
  }

  const sideEffects =
    decision === 'stale' || !lead
      ? { accepted_cap: 'skipped' as const, whatsapp: 'skipped' as const, payout: 'skipped' as const }
      : await applyDownstream(
          store,
          auth.integration.id,
          validated.value.event_type,
          lead,
          validated.value.event_id,
        );

  await store.saveEvent({
    integration_id: auth.integration.id,
    event_id: validated.value.event_id,
    event_type: validated.value.event_type,
    external_lead_id: validated.value.lead.external_lead_id,
    occurred_at: validated.value.occurred_at,
    received_at: store.nowIso(),
    payload_redacted: redactForIntegrationLog(validated.value),
    side_effects: sideEffects,
  });

  const status = action === 'created' ? 201 : 200;
  await finalizeLog(store, {
    integrationId: auth.integration.id,
    requestId: auth.requestId,
    method: 'POST',
    path: integrationLogPath(input.authMode, '/leads'),
    status,
    outcome: 'success',
    startedAt,
    metadata: { action, event_id: validated.value.event_id },
  });

  return {
    status,
    body: {
      action,
      event_id: validated.value.event_id,
      external_lead_id: validated.value.lead.external_lead_id,
      lead_id: lead?.id ?? null,
      side_effects: sideEffects,
    },
  };
}

export async function handleLeadPatch(
  store: IntegrationIngestStore,
  input: {
    headers: Headers | Record<string, string | null | undefined>;
    rawBody: string;
    parsedBody: unknown;
    externalLeadId: string;
    clientIp?: string | null;
    authMode?: IntegrationAuthMode;
  },
): Promise<IngestHttpResult> {
  const startedAt = Date.now();
  const auth = await authorizeRequest(store, input);
  if (!auth.ok) return auth.result;

  const existing = await store.findLead(auth.integration.id, input.externalLeadId);
  if (!existing) {
    await finalizeLog(store, {
      integrationId: auth.integration.id,
      requestId: auth.requestId,
      method: 'PATCH',
      path: integrationLogPath(input.authMode, `/leads/${input.externalLeadId}`),
      status: 404,
      outcome: 'rejected',
      errorCode: 'NOT_FOUND',
      startedAt,
    });
    return { status: 404, body: { error: 'Lead not found.' } };
  }

  const validated = validateLeadPatchPayload(input.parsedBody);
  if (!validated.ok) {
    return {
      status: 422,
      body: { error: validated.error, fields: validated.fields ?? [] },
    };
  }

  const existingEvent = await store.findEvent(auth.integration.id, validated.value.event_id);
  if (existingEvent) {
    return {
      status: 200,
      body: {
        action: 'duplicate',
        event_id: validated.value.event_id,
        external_lead_id: input.externalLeadId,
        lead_id: existing.id,
      },
    };
  }

  const nextStatus = validated.value.lead.status ?? existing.status;
  const decision = shouldApplyEvent({
    currentOccurredAt: existing.last_event_occurred_at,
    currentEventId: existing.last_event_id,
    currentStatus: existing.status,
    incomingOccurredAt: validated.value.occurred_at,
    incomingEventId: validated.value.event_id,
    incomingStatus: nextStatus,
  });

  let lead = existing;
  let action: 'updated' | 'stale_ignored' = 'updated';
  if (decision === 'stale') {
    action = 'stale_ignored';
  } else {
    const {
      campaign_id: crmCampaign,
      affiliate_id: crmAffiliate,
      ...patchLead
    } = validated.value.lead;
    lead = {
      ...existing,
      ...Object.fromEntries(Object.entries(patchLead).filter(([, v]) => v !== undefined)),
      campaign_external_id:
        crmCampaign !== undefined ? crmCampaign : existing.campaign_external_id,
      affiliate_external_id:
        crmAffiliate !== undefined ? crmAffiliate : existing.affiliate_external_id,
      campaign_id: existing.campaign_id,
      affiliate_id: existing.affiliate_id,
      status: nextStatus,
      tracking: mergeTracking(existing.tracking, validated.value.lead.tracking ?? {}),
      fields: { ...existing.fields, ...(validated.value.lead.fields ?? {}) },
      metadata: { ...existing.metadata, ...(validated.value.lead.metadata ?? {}) },
      last_event_id: validated.value.event_id,
      last_event_occurred_at: validated.value.occurred_at,
      updated_at: store.nowIso(),
    } as LeadProjection;
    lead = await saveLead(store, lead);
    if (existing.status !== lead.status) {
      await store.appendStatusHistory({
        lead_id: lead.id,
        integration_id: auth.integration.id,
        event_id: validated.value.event_id,
        from_status: existing.status,
        to_status: lead.status,
        occurred_at: validated.value.occurred_at,
      });
    }
  }

  await store.saveEvent({
    integration_id: auth.integration.id,
    event_id: validated.value.event_id,
    event_type: 'lead.status_changed',
    external_lead_id: input.externalLeadId,
    occurred_at: validated.value.occurred_at,
    received_at: store.nowIso(),
    payload_redacted: redactForIntegrationLog(validated.value),
    side_effects: {},
  });

  await finalizeLog(store, {
    integrationId: auth.integration.id,
    requestId: auth.requestId,
    method: 'PATCH',
    path: integrationLogPath(input.authMode, `/leads/${input.externalLeadId}`),
    status: 200,
    outcome: 'success',
    startedAt,
    metadata: { action },
  });

  return {
    status: 200,
    body: {
      action,
      event_id: validated.value.event_id,
      external_lead_id: input.externalLeadId,
      lead_id: lead.id,
    },
  };
}

export async function handleLeadLifecycleEvent(
  store: IntegrationIngestStore,
  input: {
    headers: Headers | Record<string, string | null | undefined>;
    rawBody: string;
    parsedBody: unknown;
    clientIp?: string | null;
    authMode?: IntegrationAuthMode;
  },
): Promise<IngestHttpResult> {
  const startedAt = Date.now();
  const auth = await authorizeRequest(store, input);
  if (!auth.ok) return auth.result;

  const validated = validateLeadLifecycleEventPayload(input.parsedBody);
  if (!validated.ok) {
    await finalizeLog(store, {
      integrationId: auth.integration.id,
      requestId: auth.requestId,
      method: 'POST',
      path: integrationLogPath(input.authMode, '/lead-events'),
      status: 422,
      outcome: 'rejected',
      errorCode: 'VALIDATION',
      startedAt,
      metadata: { error: validated.error },
    });
    return {
      status: 422,
      body: { error: validated.error, fields: validated.fields ?? [] },
    };
  }

  const payload: LeadLifecycleEventPayload = validated.value;
  const existingEvent = await store.findEvent(auth.integration.id, payload.event_id);
  if (existingEvent) {
    await finalizeLog(store, {
      integrationId: auth.integration.id,
      requestId: auth.requestId,
      method: 'POST',
      path: integrationLogPath(input.authMode, '/lead-events'),
      status: 200,
      outcome: 'duplicate',
      startedAt,
      metadata: { event_id: payload.event_id },
    });
    return {
      status: 200,
      body: {
        action: 'duplicate',
        event_id: payload.event_id,
        external_lead_id: payload.external_lead_id,
        side_effects: existingEvent.side_effects,
      },
    };
  }

  let lead = await store.findLead(auth.integration.id, payload.external_lead_id);
  if (!lead && payload.event_type === 'lead.created') {
    lead = {
      id: store.newId(),
      integration_id: auth.integration.id,
      external_lead_id: payload.external_lead_id,
      campaign_external_id: null,
      affiliate_external_id: null,
      campaign_id: null,
      affiliate_id: null,
      status: 'created',
      region: null,
      country: null,
      payout: payload.payout ?? null,
      currency: payload.currency ?? null,
      filter_reason: payload.filter_reason ?? null,
      tracking: payload.tracking ?? {},
      fields: {},
      metadata: payload.metadata ?? {},
      source_occurred_at: payload.occurred_at,
      accepted_at: null,
      sold_at: null,
      last_event_id: payload.event_id,
      last_event_occurred_at: payload.occurred_at,
      created_at: store.nowIso(),
      updated_at: store.nowIso(),
    };
    lead = await saveLead(store, lead);
  }

  if (!lead) {
    await finalizeLog(store, {
      integrationId: auth.integration.id,
      requestId: auth.requestId,
      method: 'POST',
      path: integrationLogPath(input.authMode, '/lead-events'),
      status: 404,
      outcome: 'rejected',
      errorCode: 'NOT_FOUND',
      startedAt,
    });
    return { status: 404, body: { error: 'Lead not found.' } };
  }

  const nextStatus =
    statusFromEventType(payload.event_type, payload.status) ?? lead.status;
  const decision = shouldApplyEvent({
    currentOccurredAt: lead.last_event_occurred_at,
    currentEventId: lead.last_event_id,
    currentStatus: lead.status,
    incomingOccurredAt: payload.occurred_at,
    incomingEventId: payload.event_id,
    incomingStatus: nextStatus,
    forceCorrection: payload.event_type === 'lead.corrected',
  });

  const previousStatus = lead.status;
  if (decision !== 'stale') {
    lead = {
      ...lead,
      status: nextStatus,
      payout: payload.payout !== undefined ? payload.payout : lead.payout,
      currency: payload.currency !== undefined ? payload.currency : lead.currency,
      filter_reason:
        payload.filter_reason !== undefined ? payload.filter_reason : lead.filter_reason,
      tracking: mergeTracking(lead.tracking, payload.tracking ?? {}),
      metadata: { ...lead.metadata, ...(payload.metadata ?? {}) },
      accepted_at:
        nextStatus === 'accepted' ? payload.occurred_at : lead.accepted_at,
      sold_at: nextStatus === 'sold' ? payload.occurred_at : lead.sold_at,
      last_event_id: payload.event_id,
      last_event_occurred_at: payload.occurred_at,
      updated_at: store.nowIso(),
    };
    lead = await saveLead(store, lead);
    if (previousStatus !== lead.status) {
      await store.appendStatusHistory({
        lead_id: lead.id,
        integration_id: auth.integration.id,
        event_id: payload.event_id,
        from_status: previousStatus,
        to_status: lead.status,
        occurred_at: payload.occurred_at,
      });
    }
  }

  const sideEffects =
    decision === 'stale'
      ? { accepted_cap: 'skipped' as const, whatsapp: 'skipped' as const, payout: 'skipped' as const }
      : await applyDownstream(
          store,
          auth.integration.id,
          payload.event_type,
          lead,
          payload.event_id,
        );

  await store.saveEvent({
    integration_id: auth.integration.id,
    event_id: payload.event_id,
    event_type: payload.event_type,
    external_lead_id: payload.external_lead_id,
    occurred_at: payload.occurred_at,
    received_at: store.nowIso(),
    payload_redacted: redactForIntegrationLog(payload),
    side_effects: sideEffects,
  });

  await finalizeLog(store, {
    integrationId: auth.integration.id,
    requestId: auth.requestId,
    method: 'POST',
    path: integrationLogPath(input.authMode, '/lead-events'),
    status: 200,
    outcome: 'success',
    startedAt,
    metadata: { event_type: payload.event_type, decision },
  });

  return {
    status: 200,
    body: {
      action: decision === 'stale' ? 'stale_ignored' : 'updated',
      event_id: payload.event_id,
      external_lead_id: payload.external_lead_id,
      lead_id: lead.id,
      side_effects: sideEffects,
    },
  };
}

export async function handleRequestStatusLookup(
  store: IntegrationIngestStore,
  input: {
    headers: Headers | Record<string, string | null | undefined>;
    rawBody?: string;
    requestIdParam: string;
    clientIp?: string | null;
    authMode?: IntegrationAuthMode;
  },
): Promise<IngestHttpResult> {
  const auth = await authorizeRequest(store, {
    headers: input.headers,
    rawBody: input.rawBody ?? '',
    clientIp: input.clientIp,
    authMode: input.authMode,
  });
  if (!auth.ok) return auth.result;

  const log = await store.getRequestLog(auth.integration.id, input.requestIdParam);
  if (!log) {
    return { status: 404, body: { error: 'Request not found.' } };
  }
  return {
    status: 200,
    body: {
      request_id: log.request_id,
      status_code: log.status_code,
      outcome: log.outcome,
      received_at: log.received_at,
      duration_ms: log.duration_ms,
      error_code: log.error_code,
    },
  };
}
