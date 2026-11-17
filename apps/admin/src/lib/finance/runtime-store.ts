/** Process-local finance store for local/CI without live Supabase (ADR-037). */

import { FinanceMemoryStore } from '@affluxa/shared';

declare global {
  // eslint-disable-next-line no-var
  var __affluxaFinanceStore: FinanceMemoryStore | undefined;
}

export function getFinanceRuntimeStore(): FinanceMemoryStore {
  if (!globalThis.__affluxaFinanceStore) {
    globalThis.__affluxaFinanceStore = new FinanceMemoryStore();
  }
  return globalThis.__affluxaFinanceStore;
}

export function resetFinanceRuntimeStoreForTests(): void {
  globalThis.__affluxaFinanceStore = new FinanceMemoryStore();
}
