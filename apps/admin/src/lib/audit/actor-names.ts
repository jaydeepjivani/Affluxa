import { createClient } from '@/lib/supabase/server';

export type ActorName = { name: string; role: string | null };

/**
 * Display names for audit actors (profiles: display_name, role). Emails are never used —
 * the audit view treats them as sensitive. Read-only;
 * returns an empty map if profiles can't be read, so the page falls back to IDs.
 */
export async function loadActorNames(ids: Array<string | null>): Promise<Record<string, ActorName>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))].slice(0, 100);
  if (!unique.length) return {};
  try {
    const supabase = await createClient();
    const { data } = await supabase.from('profiles').select('id, display_name, role').in('id', unique);
    const names: Record<string, ActorName> = {};
    for (const row of (data ?? []) as Array<{ id: string; display_name: string | null; role: string | null }>) {
      names[row.id] = { name: row.display_name || `${row.id.slice(0, 8)}…`, role: row.role };
    }
    return names;
  } catch {
    return {};
  }
}
