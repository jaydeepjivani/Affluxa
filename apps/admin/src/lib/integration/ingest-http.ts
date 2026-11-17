import {
  handleIntegrationHealth,
  handleLeadLifecycleEvent,
  handleLeadPatch,
  handleLeadSync,
  handleRequestStatusLookup,
  INTEGRATION_MAX_BODY_BYTES,
} from '@affluxa/shared';
import { NextResponse } from 'next/server';
import { getRateBucket, getRuntimeIntegrationStore } from './runtime-store';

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

async function enforceRateLimit(request: Request): Promise<NextResponse | null> {
  const keyId = request.headers.get('x-integration-key');
  if (!keyId) return null;
  const store = getRuntimeIntegrationStore();
  const key = await store.getKeyByKeyId(keyId);
  if (!key) return null;
  const integration = await store.getIntegration(key.integration_id);
  if (!integration) return null;
  if (!checkRateLimit(integration.id, integration.rate_limit_per_minute)) {
    return NextResponse.json({ error: 'Rate limit exceeded.' }, { status: 429 });
  }
  return null;
}

export async function integrationHealth(request: Request): Promise<NextResponse> {
  const limited = await enforceRateLimit(request);
  if (limited) return limited;
  const store = getRuntimeIntegrationStore();
  const result = await handleIntegrationHealth(store, {
    headers: request.headers,
    rawBody: '',
    clientIp: clientIp(request),
  });
  return NextResponse.json(result.body, { status: result.status });
}

export async function integrationLeadSync(request: Request): Promise<NextResponse> {
  const limited = await enforceRateLimit(request);
  if (limited) return limited;
  const body = await readRawBody(request);
  if (!body.ok) return body.response;
  const store = getRuntimeIntegrationStore();
  const result = await handleLeadSync(store, {
    headers: request.headers,
    rawBody: body.rawBody,
    parsedBody: body.parsed,
    clientIp: clientIp(request),
  });
  return NextResponse.json(result.body, { status: result.status });
}

export async function integrationLeadPatch(
  request: Request,
  externalLeadId: string,
): Promise<NextResponse> {
  const limited = await enforceRateLimit(request);
  if (limited) return limited;
  const body = await readRawBody(request);
  if (!body.ok) return body.response;
  const store = getRuntimeIntegrationStore();
  const result = await handleLeadPatch(store, {
    headers: request.headers,
    rawBody: body.rawBody,
    parsedBody: body.parsed,
    externalLeadId,
    clientIp: clientIp(request),
  });
  return NextResponse.json(result.body, { status: result.status });
}

export async function integrationLeadEvents(request: Request): Promise<NextResponse> {
  const limited = await enforceRateLimit(request);
  if (limited) return limited;
  const body = await readRawBody(request);
  if (!body.ok) return body.response;
  const store = getRuntimeIntegrationStore();
  const result = await handleLeadLifecycleEvent(store, {
    headers: request.headers,
    rawBody: body.rawBody,
    parsedBody: body.parsed,
    clientIp: clientIp(request),
  });
  return NextResponse.json(result.body, { status: result.status });
}

export async function integrationRequestLookup(
  request: Request,
  requestId: string,
): Promise<NextResponse> {
  const limited = await enforceRateLimit(request);
  if (limited) return limited;
  const store = getRuntimeIntegrationStore();
  const result = await handleRequestStatusLookup(store, {
    headers: request.headers,
    rawBody: '',
    requestIdParam: requestId,
    clientIp: clientIp(request),
  });
  return NextResponse.json(result.body, { status: result.status });
}
