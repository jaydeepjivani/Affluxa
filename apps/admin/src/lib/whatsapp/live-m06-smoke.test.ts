/**
 * Opt-in live smoke: enqueue via RPC + claim/update via service-role worker path.
 * Run: AFFLUXA_LIVE_STORE_TESTS=1 pnpm --filter admin exec vitest run src/lib/whatsapp/live-m06-smoke.test.ts
 */
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createServiceClient } from '@/lib/supabase/service';
import { listQueue, runWhatsAppWorker, upsertTemplate } from './whatsapp-service';

const live = process.env.AFFLUXA_LIVE_STORE_TESTS === '1';

describe.runIf(live)('live M06 WhatsApp repository smoke', () => {
  it(
    'enqueues sold notification and claims via worker RPC path',
    async () => {
      process.env.AFFLUXA_LIVE_STORE_TESTS = '1';
      delete process.env.AFFLUXA_FORCE_MEMORY_STORES;

      const supabase = createServiceClient();
      const integrationId = randomUUID();
      const now = new Date().toISOString();
      const slug = `wa-smoke-${Date.now()}`;

      const { error: intErr } = await supabase.from('integrations').insert({
        id: integrationId,
        name: 'WA smoke',
        slug,
        status: 'active',
        description: 'm06 smoke',
        ip_allowlist: [],
        rate_limit_per_minute: 120,
        permissions: ['leads.write'],
        created_at: now,
        updated_at: now,
      });
      expect(intErr).toBeNull();

      const template = await upsertTemplate(
        {
          name: `smoke-tpl-${Date.now()}`,
          event_type: 'lead.sold',
          body: 'Sold {external_lead_id}',
          status: 'active',
        },
        // Avoid FK to profiles — repository stores created_by as-is; use null via memory path then DB upsert.
        'system',
      );
      // created_by may fail FK; insert template directly if service path rejects.
      if (!template.ok) {
        const templateId = randomUUID();
        const { error: tplErr } = await supabase.from('notification_templates').insert({
          id: templateId,
          name: `smoke-tpl-${Date.now()}`,
          event_type: 'lead.sold',
          body: 'Sold {external_lead_id}',
          version: 1,
          status: 'active',
          created_by: null,
          created_at: now,
          updated_at: now,
        });
        expect(tplErr).toBeNull();
      } else {
        expect(template.ok).toBe(true);
      }

      const externalLeadId = `WA-${Date.now()}`;
      const eventId = `evt_wa_${Date.now()}`;
      const { data: enqueueResult, error: enqueueErr } = await supabase.rpc(
        'enqueue_sold_whatsapp_notification',
        {
          p_integration_id: integrationId,
          p_lead_id: null,
          p_external_lead_id: externalLeadId,
          p_event_id: eventId,
          p_affiliate_id: null,
          p_campaign_id: null,
        },
      );
      expect(enqueueErr).toBeNull();
      expect(enqueueResult).toBe('queued');

      const listed = await listQueue(20);
      expect(listed.ok).toBe(true);
      if (listed.ok) {
        expect(
          listed.value.some((row) => row.external_lead_id === externalLeadId),
        ).toBe(true);
      }

      const worker = await runWhatsAppWorker(
        '00000000-0000-4000-8000-000000000001',
        5,
        {
          testConnection: async () => ({ ok: true as const, status: 'connected' }),
          sendText: async () => ({
            ok: true as const,
            provider_message_id: `msg_${Date.now()}`,
            acceptance: 'accepted' as const,
            raw_redacted: { idMessage: `msg_${Date.now()}` },
          }),
        },
      );
      expect(worker.ok).toBe(true);
      if (worker.ok) {
        expect(worker.value.processed).toBeGreaterThanOrEqual(1);
      }
    },
    45_000,
  );
});
