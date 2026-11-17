import { parsePageParams, rangeOffset, type PageResult } from '@affluxa/shared';
import { createClient } from '@/lib/supabase/server';

export type AuditLogRecord = {
  id: string;
  actor_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

export async function listAuditLogs(options?: {
  q?: string;
  resource_type?: string;
  page?: string;
  pageSize?: string;
}): Promise<ServiceResult<PageResult<AuditLogRecord>>> {
  const pageParams = parsePageParams({
    page: options?.page,
    pageSize: options?.pageSize,
  });
  const { from, to } = rangeOffset(pageParams);
  const supabase = await createClient();

  let query = supabase
    .from('admin_audit_logs')
    .select(
      'id, actor_id, action, resource_type, resource_id, metadata, created_at',
      { count: 'exact' },
    )
    .order('created_at', { ascending: false })
    .range(from, to);

  if (options?.resource_type) {
    query = query.eq('resource_type', options.resource_type);
  }
  if (options?.q) {
    const q = options.q.replace(/[%_,.()]/g, ' ').trim();
    if (q) {
      query = query.or(
        `action.ilike.%${q}%,resource_type.ilike.%${q}%,resource_id.ilike.%${q}%`,
      );
    }
  }

  const { data, error, count } = await query;
  if (error) {
    return { ok: false, error: 'Failed to list audit logs.', status: 500 };
  }

  const total = count ?? 0;
  return {
    ok: true,
    value: {
      items: (data ?? []).map((row) => ({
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
      })),
      page: pageParams.page,
      pageSize: pageParams.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageParams.pageSize)),
    },
  };
}
