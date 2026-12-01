import {
  parsePageParams,
  rangeOffset,
  toAuditExplorerRecord,
  type AuditExplorerRecord,
  type PageResult,
  AUDIT_RETENTION_DAYS,
  AUDIT_TAMPER_RESISTANCE,
} from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

declare global {
  // eslint-disable-next-line no-var
  var __affluxaAuditMemoryLogs:
    | Array<{
        id: string;
        actor_id: string | null;
        action: string;
        resource_type: string;
        resource_id: string | null;
        metadata: Record<string, unknown>;
        created_at: string;
      }>
    | undefined;
}

function getMemoryAuditLogs() {
  if (!globalThis.__affluxaAuditMemoryLogs) {
    globalThis.__affluxaAuditMemoryLogs = [];
  }
  return globalThis.__affluxaAuditMemoryLogs;
}

export function seedAuditLogForTests(row: {
  id?: string;
  actor_id?: string | null;
  action: string;
  resource_type: string;
  resource_id?: string | null;
  metadata?: Record<string, unknown>;
  created_at?: string;
}): void {
  const logs = getMemoryAuditLogs();
  logs.unshift({
    id: row.id ?? `audit-${logs.length + 1}`,
    actor_id: row.actor_id ?? null,
    action: row.action,
    resource_type: row.resource_type,
    resource_id: row.resource_id ?? null,
    metadata: row.metadata ?? {},
    created_at: row.created_at ?? new Date().toISOString(),
  });
}

export function resetAuditMemoryForTests(): void {
  globalThis.__affluxaAuditMemoryLogs = [];
}

/** Append one audit row in memory and, when the database is configured, in admin_audit_logs. */
export async function appendAuditLog(entry: {
  actorId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata?: Record<string, unknown>;
}): Promise<string | null> {
  seedAuditLogForTests({
    actor_id: entry.actorId,
    action: entry.action,
    resource_type: entry.resourceType,
    resource_id: entry.resourceId,
    metadata: entry.metadata ?? {},
  });
  const live =
    process.env.VITEST !== 'true' &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!live) return null;
  try {
    const supabase = await createClient();
    const { error } = await supabase.from('admin_audit_logs').insert({
      actor_id: entry.actorId,
      action: entry.action,
      resource_type: entry.resourceType,
      resource_id: entry.resourceId,
      metadata: entry.metadata ?? {},
    });
    return error ? error.message : null;
  } catch (error) {
    return error instanceof Error ? error.message : 'Audit log failed.';
  }
}

export function getAuditGovernanceNotes() {
  return {
    retention_days: AUDIT_RETENTION_DAYS,
    tamper_resistance: AUDIT_TAMPER_RESISTANCE,
  };
}

function filterMemoryLogs(options?: {
  q?: string;
  resource_type?: string;
  action?: string;
  actor_id?: string;
  correlation_id?: string;
  from?: string;
  to?: string;
}) {
  let rows = [...getMemoryAuditLogs()];
  if (options?.resource_type) {
    rows = rows.filter((r) => r.resource_type === options.resource_type);
  }
  if (options?.action) {
    const action = options.action.toLowerCase();
    rows = rows.filter((r) => r.action.toLowerCase().includes(action));
  }
  if (options?.actor_id) {
    rows = rows.filter((r) => r.actor_id === options.actor_id);
  }
  if (options?.from) {
    rows = rows.filter((r) => r.created_at >= options.from!);
  }
  if (options?.to) {
    rows = rows.filter((r) => r.created_at <= options.to!);
  }
  if (options?.correlation_id) {
    rows = rows.filter(
      (r) =>
        r.metadata.correlation_id === options.correlation_id ||
        r.metadata.correlationId === options.correlation_id,
    );
  }
  if (options?.q) {
    const q = options.q.trim().toLowerCase();
    rows = rows.filter((r) =>
      [r.action, r.resource_type, r.resource_id ?? '', JSON.stringify(r.metadata)]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }
  return rows;
}

export async function listAuditLogs(options?: {
  q?: string;
  resource_type?: string;
  action?: string;
  actor_id?: string;
  correlation_id?: string;
  from?: string;
  to?: string;
  page?: string;
  pageSize?: string;
}): Promise<ServiceResult<PageResult<AuditExplorerRecord>>> {
  const pageParams = parsePageParams({
    page: options?.page,
    pageSize: options?.pageSize,
  });
  const { from, to } = rangeOffset(pageParams);

  // Vitest / explicit memory mode uses in-process store (ADR-042).
  // Live configured environments must surface DB errors (no silent empty ok).
  const forceMemory =
    process.env.VITEST === 'true' ||
    process.env.AFFLUXA_AUDIT_MEMORY === '1' ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!forceMemory) {
    try {
      const supabase = await createClient();
      let query = supabase
        .from('admin_audit_logs')
        .select(
          'id, actor_id, action, resource_type, resource_id, metadata, created_at',
          { count: 'exact' },
        )
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .range(from, to);

      if (options?.resource_type) {
        query = query.eq('resource_type', options.resource_type);
      }
      if (options?.action) {
        query = query.ilike(
          'action',
          `%${options.action.replace(/[%_]/g, '')}%`,
        );
      }
      if (options?.actor_id) {
        query = query.eq('actor_id', options.actor_id);
      }
      if (options?.from) {
        query = query.gte('created_at', options.from);
      }
      if (options?.to) {
        query = query.lte('created_at', options.to);
      }
      if (options?.q) {
        const q = options.q.replace(/[%_,.()]/g, ' ').trim();
        if (q) {
          query = query.or(
            `action.ilike.%${q}%,resource_type.ilike.%${q}%,resource_id.ilike.%${q}%`,
          );
        }
      }
      if (options?.correlation_id) {
        query = query.contains('metadata', {
          correlation_id: options.correlation_id,
        });
      }

      const { data, error, count } = await query;
      if (error) {
        return {
          ok: false,
          error: 'Failed to list audit logs.',
          status: 500,
        };
      }
      const total = count ?? 0;
      return {
        ok: true,
        value: {
          items: (data ?? []).map((row) =>
            toAuditExplorerRecord({
              id: String(row.id),
              actor_id: (row.actor_id as string | null) ?? null,
              action: String(row.action),
              resource_type: String(row.resource_type),
              resource_id: (row.resource_id as string | null) ?? null,
              metadata:
                row.metadata && typeof row.metadata === 'object'
                  ? (row.metadata as Record<string, unknown>)
                  : {},
              created_at: String(row.created_at),
            }),
          ),
          page: pageParams.page,
          pageSize: pageParams.pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / pageParams.pageSize)),
        },
      };
    } catch {
      return {
        ok: false,
        error: 'Failed to list audit logs.',
        status: 500,
      };
    }
  }

  const rows = filterMemoryLogs(options);
  const total = rows.length;
  const pageRows = rows.slice(from, to + 1);
  return {
    ok: true,
    value: {
      items: pageRows.map((row) => toAuditExplorerRecord(row)),
      page: pageParams.page,
      pageSize: pageParams.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageParams.pageSize)),
    },
  };
}

/** Every matching audit row, newest first, up to `maxPages` pages of 100. */
export async function listAuditLogsAll(
  options?: Omit<NonNullable<Parameters<typeof listAuditLogs>[0]>, 'page' | 'pageSize'>,
  maxPages = 4,
): Promise<ServiceResult<AuditExplorerRecord[]>> {
  const items: AuditExplorerRecord[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const result = await listAuditLogs({ ...options, page: String(page), pageSize: '100' });
    if (!result.ok) {
      if (page === 1) return result;
      break;
    }
    items.push(...result.value.items);
    if (page >= result.value.totalPages) break;
  }
  return { ok: true, value: items };
}
