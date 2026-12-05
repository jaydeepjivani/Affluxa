/**
 * M08.7 — Audit log metadata redaction and explorer helpers.
 * Sensitive values are redacted before API/UI responses.
 */

export const AUDIT_SENSITIVE_KEYS = [
  'password',
  'secret',
  'token',
  'api_key',
  'apiKey',
  'authorization',
  'credential',
  'encryption_key',
  'webhook_secret',
  'hmac_secret',
  'service_role',
  'phone',
  'email',
  'fields',
  'customer',
  'raw_body',
  'storage_path',
] as const;

export const AUDIT_RETENTION_DAYS = 365;
export const AUDIT_TAMPER_RESISTANCE =
  'Append-oriented admin_audit_logs; no UPDATE/DELETE policies for authenticated roles; service-role retention jobs only; application never mutates historical rows.';

export type AuditExplorerRecord = {
  id: string;
  actor_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  correlation_id: string | null;
  before_summary: string | null;
  after_summary: string | null;
  created_at: string;
};

function isSensitiveKey(key: string): boolean {
  const lower = key.toLowerCase();
  return AUDIT_SENSITIVE_KEYS.some(
    (s) => lower === s.toLowerCase() || lower.includes(s.toLowerCase()),
  );
}

export function redactAuditValue(value: unknown): unknown {
  if (value == null) return value;
  if (typeof value === 'string') {
    if (value.length > 256) return `${value.slice(0, 64)}…[truncated]`;
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map((v) => redactAuditValue(v));
  if (typeof value === 'object') {
    return redactAuditMetadata(value as Record<string, unknown>);
  }
  return '[redacted]';
}

export function redactAuditMetadata(
  metadata: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (isSensitiveKey(key)) {
      out[key] = '[REDACTED]';
      continue;
    }
    out[key] = redactAuditValue(value);
  }
  return out;
}

export function extractCorrelationId(
  metadata: Record<string, unknown>,
): string | null {
  const raw =
    metadata.correlation_id ??
    metadata.correlationId ??
    metadata.request_id ??
    metadata.requestId;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

export function extractBeforeAfter(metadata: Record<string, unknown>): {
  before_summary: string | null;
  after_summary: string | null;
} {
  const before = metadata.before ?? metadata.before_summary;
  const after = metadata.after ?? metadata.after_summary;
  const summarize = (value: unknown): string | null => {
    if (value == null) return null;
    if (typeof value === 'string') return value.slice(0, 500);
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (Array.isArray(value)) {
      return value.map((item) => (item == null ? '—' : typeof item === 'object' ? JSON.stringify(item) : String(item))).join(', ').slice(0, 500);
    }
    if (typeof value === 'object') {
      const parts = Object.entries(value as Record<string, unknown>).map(([key, item]) => {
        const shown = item == null ? '—' : typeof item === 'object' ? JSON.stringify(item) : String(item);
        return `${key}: ${shown}`;
      });
      const text = parts.join(' · ');
      return text ? text.slice(0, 500) : null;
    }
    try {
      return JSON.stringify(redactAuditValue(value)).slice(0, 500);
    } catch {
      return null;
    }
  };
  return {
    before_summary: summarize(before),
    after_summary: summarize(after),
  };
}

export function toAuditExplorerRecord(row: {
  id: string;
  actor_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}): AuditExplorerRecord {
  const metadata = redactAuditMetadata(
    row.metadata && typeof row.metadata === 'object' ? row.metadata : {},
  );
  const { before_summary, after_summary } = extractBeforeAfter(metadata);
  return {
    id: row.id,
    actor_id: row.actor_id,
    action: row.action,
    resource_type: row.resource_type,
    resource_id: row.resource_id,
    metadata,
    correlation_id: extractCorrelationId(metadata),
    before_summary,
    after_summary,
    created_at: row.created_at,
  };
}

/** True when metadata JSON contains no cleartext sensitive key values. */
export function auditMetadataIsRedacted(
  metadata: Record<string, unknown>,
): boolean {
  for (const [key, value] of Object.entries(metadata)) {
    if (isSensitiveKey(key) && value !== '[REDACTED]') return false;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if (!auditMetadataIsRedacted(value as Record<string, unknown>)) {
        return false;
      }
    }
  }
  return true;
}
