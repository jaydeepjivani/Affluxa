/**
 * Opt-in live smoke for M07 finance write-through.
 * Run: AFFLUXA_LIVE_STORE_TESTS=1 pnpm --filter admin exec vitest run src/lib/finance/live-m07-smoke.test.ts
 */
import { describe, expect, it } from 'vitest';
import { createServiceClient } from '@/lib/supabase/service';
import {
  generateInvoices,
  listAdminInvoices,
  seedFinanceAffiliateForTests,
  seedFinanceLedgerForTests,
} from './finance-service';
import { resetFinanceRuntimeStoreForTests } from './runtime-store';

const live = process.env.AFFLUXA_LIVE_STORE_TESTS === '1';
const AFFILIATE_ID = '11111111-1111-4111-8111-111111111111';

describe.runIf(live)('live M07 finance repository smoke', () => {
  it(
    'generates an invoice into affiliate_invoices',
    async () => {
      process.env.AFFLUXA_LIVE_STORE_TESTS = '1';
      delete process.env.AFFLUXA_FORCE_MEMORY_STORES;
      resetFinanceRuntimeStoreForTests();
      seedFinanceAffiliateForTests(AFFILIATE_ID);
      seedFinanceLedgerForTests([
        {
          id: `ledger-${Date.now()}`,
          affiliate_id: AFFILIATE_ID,
          lead_id: null,
          event_id: `evt_fin_${Date.now()}`,
          payout: 42.5,
          currency: 'USD',
          occurred_at: '2026-10-15T12:00:00.000Z',
        },
      ]);

      const generated = await generateInvoices(
        {
          year: 2026,
          month: 10,
          timezone: 'UTC',
          include_zero: false,
          force_regenerate: true,
        },
        'system',
      );
      expect(generated.ok).toBe(true);
      if (!generated.ok) {
        expect(generated.error).toBeUndefined();
        return;
      }
      expect(generated.value.created.length).toBeGreaterThanOrEqual(1);

      const created = generated.value.created[0]!;
      const supabase = createServiceClient();
      const { data } = await supabase
        .from('affiliate_invoices')
        .select('id, invoice_reference, amount, invoice_status, affiliate_id')
        .eq('id', created.id)
        .maybeSingle();
      expect(data?.affiliate_id).toBe(AFFILIATE_ID);
      expect(data?.invoice_status).toBe('awaiting_upload');

      const listed = await listAdminInvoices({ affiliate_id: AFFILIATE_ID });
      expect(listed.ok).toBe(true);
      if (listed.ok) {
        expect(listed.value.some((row) => row.id === created.id)).toBe(true);
      }
    },
    45_000,
  );
});
