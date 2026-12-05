/**
 * Field-level before/after snapshots for admin audit rows.
 * Values are display strings. Sensitive keys are masked before they are stored.
 */
import { AUDIT_SENSITIVE_KEYS } from './audit-redaction';

export type AuditFieldChange = {
  field: string;
  from: string;
  to: string;
};

const SKIP_FIELDS = new Set([
  'id',
  'created_at',
  'updated_at',
  'deleted_at',
  'created_by',
  'updated_by',
]);

const NOISE_KEYS = new Set([
  'before',
  'after',
  'before_summary',
  'after_summary',
  'changes',
  'keys',
  'correlation_id',
  'correlationId',
  'request_id',
  'requestId',
]);

const MAX_CHANGES = 40;
const MAX_VALUE = 180;

function isSensitiveKey(key: string): boolean {
  const lower = key.toLowerCase();
  return AUDIT_SENSITIVE_KEYS.some((item) => lower === item.toLowerCase() || lower.includes(item.toLowerCase()));
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Stable text used to decide whether a value actually changed. */
function canonical(value: unknown): string {
  if (value == null || value === '') return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function clip(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= MAX_VALUE) return clean;
  return `${clean.slice(0, MAX_VALUE - 1)}…`;
}

/** One value as it should appear in the activity drawer. */
export function formatAuditValue(key: string, value: unknown): string {
  if (value == null || value === '') return '—';
  if (isSensitiveKey(key)) return '[REDACTED]';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return clip(value);
  if (Array.isArray(value)) {
    if (!value.length) return '—';
    return clip(value.map((item) => (typeof item === 'object' ? canonical(item) : String(item ?? ''))).join(', '));
  }
  return clip(canonical(value));
}

export function auditFieldLabel(field: string): string {
  const words = field.replace(/[_./]+/g, ' ').trim();
  if (!words) return field;
  return words.replace(/\b\w/g, (char) => char.toUpperCase());
}

function pushChange(changes: AuditFieldChange[], field: string, from: unknown, to: unknown): void {
  if (SKIP_FIELDS.has(field) || changes.length >= MAX_CHANGES) return;
  if (canonical(from) === canonical(to)) return;
  changes.push({
    field,
    from: formatAuditValue(field, from),
    to: formatAuditValue(field, to),
  });
}

/** Changed fields only. A null before means the record was created. */
export function diffAuditRecords(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
): AuditFieldChange[] {
  const left = before ?? {};
  const right = after ?? {};
  const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])];
  const changes: AuditFieldChange[] = [];
  for (const key of keys) {
    const from = key in left ? left[key] : null;
    const to = key in right ? right[key] : null;
    pushChange(changes, key, before ? from : null, after ? to : null);
  }
  return changes;
}

function isStoredChange(value: unknown): value is AuditFieldChange {
  if (!isPlainObject(value)) return false;
  return typeof value.field === 'string' && typeof value.from === 'string' && typeof value.to === 'string';
}

/**
 * Read a stored audit metadata object as field changes.
 * Prefers the `changes` list, then before/after objects, then older flat metadata.
 */
export function readAuditFieldChanges(metadata: Record<string, unknown> | null | undefined): AuditFieldChange[] {
  if (!metadata) return [];
  if (Array.isArray(metadata.changes) && metadata.changes.every(isStoredChange)) {
    return metadata.changes.slice(0, MAX_CHANGES);
  }

  const before = isPlainObject(metadata.before) ? metadata.before : null;
  const after = isPlainObject(metadata.after) ? metadata.after : null;
  if (before || after) return diffAuditRecords(before, after);

  const changes: AuditFieldChange[] = [];
  if ('from_status' in metadata || 'to_status' in metadata) {
    pushChange(changes, 'status', metadata.from_status ?? null, metadata.to_status ?? metadata.status ?? null);
  } else if ('from' in metadata && 'to' in metadata && !isPlainObject(metadata.from) && !isPlainObject(metadata.to)) {
    pushChange(changes, 'status', metadata.from, metadata.to);
  }

  for (const [key, value] of Object.entries(metadata)) {
    if (NOISE_KEYS.has(key) || key === 'from' || key === 'to' || key === 'from_status' || key === 'to_status') continue;
    if (value == null || value === '' || typeof value === 'object') continue;
    if (key === 'status' && changes.some((change) => change.field === 'status')) continue;
    pushChange(changes, key, null, value);
  }

  if (Array.isArray(metadata.keys)) {
    for (const key of metadata.keys) {
      if (typeof key !== 'string' || changes.some((change) => change.field === key)) continue;
      pushChange(changes, key, null, 'updated');
    }
  }
  return changes;
}

export function summarizeAuditChanges(changes: readonly AuditFieldChange[], limit = 4): string {
  if (!changes.length) return '—';
  const parts = changes.slice(0, limit).map((change) => `${auditFieldLabel(change.field)}: ${change.from} → ${change.to}`);
  if (changes.length > limit) parts.push(`+${changes.length - limit} more`);
  return parts.join(' · ');
}

/** Readable one-line summary of whatever an audit row stored. */
export function summarizeAuditMetadata(metadata: Record<string, unknown> | null | undefined): string {
  return summarizeAuditChanges(readAuditFieldChanges(metadata));
}

/**
 * Metadata for one audit insert: masked before/after, a changes list, and any extra context.
 * Context primitives stay at the top level so older readers can still see them.
 */
export function auditChangeMetadata(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
  context?: Record<string, unknown>,
): Record<string, unknown> {
  const changes = diffAuditRecords(before, after);
  const seen = new Set(changes.map((change) => change.field));
  if (context) {
    for (const [key, value] of Object.entries(context)) {
      if (seen.has(key) || SKIP_FIELDS.has(key) || value == null || value === '' || typeof value === 'object') continue;
      pushChange(changes, key, null, value);
      seen.add(key);
    }
  }
  const beforeOut: Record<string, string> = {};
  const afterOut: Record<string, string> = {};
  for (const change of changes) {
    if (change.from !== '—') beforeOut[change.field] = change.from;
    if (change.to !== '—') afterOut[change.field] = change.to;
  }
  return {
    ...(context ?? {}),
    before: beforeOut,
    after: afterOut,
    changes,
  };
}
