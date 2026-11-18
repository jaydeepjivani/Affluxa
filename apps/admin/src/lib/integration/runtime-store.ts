import {
  MemoryIntegrationStore,
  type IntegrationIngestStore,
  type IntegrationRecord,
  type IntegrationKeyMaterial,
} from '@affluxa/shared';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';
import { getSupabaseIntegrationStore } from './supabase-integration-store';

declare global {
  // eslint-disable-next-line no-var
  var __affluxaIntegrationStore: MemoryIntegrationStore | undefined;
}

/** Process-local store used when live Supabase is unavailable (local/CI). */
export function getRuntimeIntegrationStore(): MemoryIntegrationStore {
  if (!globalThis.__affluxaIntegrationStore) {
    globalThis.__affluxaIntegrationStore = new MemoryIntegrationStore();
  }
  return globalThis.__affluxaIntegrationStore;
}

/**
 * Ingest path prefers live service-role store when configured (ADR-043).
 * Admin UI property accessors keep using getRuntimeIntegrationStore().
 */
export function getIngestStore(): IntegrationIngestStore {
  if (hasServiceRoleConfigured()) {
    try {
      return getSupabaseIntegrationStore();
    } catch {
      // Fall through to memory if client construction fails.
    }
  }
  return getRuntimeIntegrationStore();
}

export function resetRuntimeIntegrationStoreForTests(): void {
  globalThis.__affluxaIntegrationStore = new MemoryIntegrationStore();
}

export type StoredAdminKey = IntegrationKeyMaterial & {
  id: string;
  label: string;
  status: 'active' | 'revoked' | 'rotated';
  last_used_at: string | null;
  created_at: string;
  revoked_at: string | null;
  secret_encrypted: string;
};

declare global {
  // eslint-disable-next-line no-var
  var __affluxaIntegrationAdminKeys: Map<string, StoredAdminKey> | undefined;
  // eslint-disable-next-line no-var
  var __affluxaIntegrationRate: Map<string, number[]> | undefined;
}

export function getAdminKeyRegistry(): Map<string, StoredAdminKey> {
  if (!globalThis.__affluxaIntegrationAdminKeys) {
    globalThis.__affluxaIntegrationAdminKeys = new Map();
  }
  return globalThis.__affluxaIntegrationAdminKeys;
}

export function getRateBucket(): Map<string, number[]> {
  if (!globalThis.__affluxaIntegrationRate) {
    globalThis.__affluxaIntegrationRate = new Map();
  }
  return globalThis.__affluxaIntegrationRate;
}

export function listRuntimeIntegrations(): IntegrationRecord[] {
  const store = getRuntimeIntegrationStore();
  return [...store.integrations.values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}
