import {
  handleIntegrationHealth,
  handleLeadLifecycleEvent,
  handleLeadPatch,
  handleLeadSync,
  handleRequestStatusLookup,
  hashIntegrationSecret,
  INTEGRATION_MAX_BODY_BYTES,
  parseBearerToken,
  type IngestHttpResult,
  type IntegrationAuthMode,
} from '@affluxa/shared';
import { NextResponse } from 'next/server';
import { fireLeadPostbacks, postbackFireInputFromPayload } from '@/lib/postbacks/fire-lead-postbacks';
import { getIngestStore, getRateBucket } from './runtime-store';

function clientIp(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || null;
  return request.headers.get('x-real-ip');
}

function checkRateLimit(integrationId: string, limitPerMinute: number): boolean {
  const bucket = getRateBucket();
  const now = Date.now();
  const windowStart = now - 60_000;
  const hits = (bucket.get(integrationId) ?? []).filter((t) => t >= windowStart);
  if (hits.length >= limitPerMinute) {
    bucket.set(integrationId, hits);
    return false;
  }
  hits.push(now);
  bucket.set(integrationId, hits);
  return true;
}

async function readRawBody(request: Request): Promise<
  { ok: true; rawBody: string; parsed: unknown } | { ok: false; response: NextResponse }
> {
  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (contentLength > INTEGRATION_MAX_BODY_BYTES) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Request body too large.' }, { status: 413 }),
    };
  }
  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, 'utf8') > INTEGRATION_MAX_BODY_BYTES) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Request body too large.' }, { status: 413 }),
    };
  }
  if (!rawBody) {
    return { ok: true, rawBody: '', parsed: {} };
  }
  try {
    return { ok: true, rawBody, parsed: JSON.parse(rawBody) };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 }),
    };
  }
}

async function integrationIdForRateLimit(
  request: Request,
  authMode: IntegrationAuthMode,
): Promise<string | null> {
  const store = getIngestStore();
  if (authMode === 'bearer') {
    const parsed = parseBearerToken(request.headers);
    if (!parsed.ok) return null;
    const key = await store.getKeyBySecretHash(hashIntegrationSecret(parsed.token));
    return key?.integration_id ?? null;
  }
  const keyId = request.headers.get('x-integration-key');
  if (!keyId) return null;
  const key = await store.getKeyByKeyId(keyId);
  return key?.integration_id ?? null;
}

async function enforceRateLimit(
  request: Request,
  authMode: IntegrationAuthMode,
): Promise<NextResponse | null> {
  const integrationId = await integrationIdForRateLimit(request, authMode);
  if (!integrationId) return null;
  const integration = await getIngestStore().getIntegration(integrationId);
  if (!integration) return null;
  if (!checkRateLimit(integration.id, integration.rate_limit_per_minute)) {
    return NextResponse.json({ error: 'Rate limit exceeded.' }, { status: 429 });
  }
  return null;
}

/** Lead ingest stays successful even when a postback cannot be sent. */
async function firePostbacksAfterIngest(parsed: unknown, result: IngestHttpResult): Promise<void> {
  if (result.status >= 400 || result.body.action === 'duplicate') return;
  const input = postbackFireInputFromPayload(parsed, result.body);
  if (!input) return;
  try {
    await fireLeadPostbacks(input);
  } catch {
    // The lead is already stored.
  }
}

export async function integrationHealth(
  request: Request,
  authMode: IntegrationAuthMode = 'hmac',
): Promise<NextResponse> {
  const limited = await enforceRateLimit(request, authMode);
  if (limited) return limited;
  const store = getIngestStore();
  const result = await handleIntegrationHealth(store, {
    headers: request.headers,
    rawBody: '',
    clientIp: clientIp(request),
    authMode,
  });
  return NextResponse.json(result.body, { status: result.status });
}

export async function integrationLeadSync(
  request: Request,
  authMode: IntegrationAuthMode = 'hmac',
): Promise<NextResponse> {
  const limited = await enforceRateLimit(request, authMode);
  if (limited) return limited;
  const body = await readRawBody(request);
  if (!body.ok) return body.response;
  const store = getIngestStore();
  const result = await handleLeadSync(store, {
    headers: request.headers,
    rawBody: body.rawBody,
    parsedBody: body.parsed,
    clientIp: clientIp(request),
    authMode,
  });
  await firePostbacksAfterIngest(body.parsed, result);
  return NextResponse.json(result.body, { status: result.status });
}

export async function integrationLeadPatch(
  request: Request,
  externalLeadId: string,
  authMode: IntegrationAuthMode = 'hmac',
): Promise<NextResponse> {
  const limited = await enforceRateLimit(request, authMode);
  if (limited) return limited;
  const body = await readRawBody(request);
  if (!body.ok) return body.response;
  const store = getIngestStore();
  const result = await handleLeadPatch(store, {
    headers: request.headers,
    rawBody: body.rawBody,
    parsedBody: body.parsed,
    externalLeadId,
    clientIp: clientIp(request),
    authMode,
  });
  return NextResponse.json(result.body, { status: result.status });
}

export async function integrationLeadEvents(
  request: Request,
  authMode: IntegrationAuthMode = 'hmac',
): Promise<NextResponse> {
  const limited = await enforceRateLimit(request, authMode);
  if (limited) return limited;
  const body = await readRawBody(request);
  if (!body.ok) return body.response;
  const store = getIngestStore();
  const result = await handleLeadLifecycleEvent(store, {
    headers: request.headers,
    rawBody: body.rawBody,
    parsedBody: body.parsed,
    clientIp: clientIp(request),
    authMode,
  });
  await firePostbacksAfterIngest(body.parsed, result);
  return NextResponse.json(result.body, { status: result.status });
}

export async function integrationRequestLookup(
  request: Request,
  requestId: string,
  authMode: IntegrationAuthMode = 'hmac',
): Promise<NextResponse> {
  const limited = await enforceRateLimit(request, authMode);
  if (limited) return limited;
  const store = getIngestStore();
  const result = await handleRequestStatusLookup(store, {
    headers: request.headers,
    rawBody: '',
    requestIdParam: requestId,
    clientIp: clientIp(request),
    authMode,
  });
  return NextResponse.json(result.body, { status: result.status });
}
