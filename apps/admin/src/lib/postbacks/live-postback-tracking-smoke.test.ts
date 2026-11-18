/**
 * Opt-in live smoke for postback + tracking-link repositories.
 * Run: AFFLUXA_LIVE_STORE_TESTS=1 pnpm --filter admin exec vitest run src/lib/postbacks/live-postback-tracking-smoke.test.ts
 */
import { describe, expect, it } from 'vitest';
import { createServiceClient } from '@/lib/supabase/service';
import { resetLeadRuntimeStoresForTests } from '@/lib/leads/lead-runtime-store';
import {
  createPostbackConfig,
  dispatchPostback,
  listPostbackConfigs,
  listPostbackLogs,
} from './postback-service';
import {
  generateTrackingLink,
  listTrackingLinks,
} from '@/lib/tracking/tracking-link-service';

const live = process.env.AFFLUXA_LIVE_STORE_TESTS === '1';
const AFFILIATE_ID = '11111111-1111-4111-8111-111111111111';

describe.runIf(live)('live postback + tracking repositories smoke', () => {
  it(
    'persists postback config/log and tracking link generation',
    async () => {
      process.env.AFFLUXA_LIVE_STORE_TESTS = '1';
      delete process.env.AFFLUXA_FORCE_MEMORY_STORES;
      resetLeadRuntimeStoresForTests();

      const supabase = createServiceClient();
      const { data: campaign, error: campaignError } = await supabase
        .from('campaigns')
        .select('id')
        .limit(1)
        .maybeSingle();
      expect(campaignError).toBeNull();
      expect(campaign?.id).toBeTruthy();
      const campaignId = String(campaign!.id);
      const stamp = Date.now();

      const created = await createPostbackConfig(
        {
          affiliate_id: AFFILIATE_ID,
          campaign_id: campaignId,
          name: `Live smoke PB ${stamp}`,
          status: 'active',
          url_template: `https://example.com/pb?e={event_id}&c={click_id}`,
          fire_on: ['lead.sold'],
          http_method: 'GET',
          secret_header_name: 'X-Smoke-Token',
          secret_value: `smoke-secret-${stamp}`,
        },
        'system',
      );
      expect(created.ok).toBe(true);
      if (!created.ok) {
        expect(created.error).toBeUndefined();
        return;
      }

      const { data: configRow } = await supabase
        .from('postback_configs')
        .select('id, name, secret_encrypted, affiliate_id')
        .eq('id', created.value.id)
        .maybeSingle();
      expect(configRow?.affiliate_id).toBe(AFFILIATE_ID);
      expect(configRow?.secret_encrypted).toBeTruthy();

      const listed = await listPostbackConfigs({ affiliate_id: AFFILIATE_ID });
      expect(listed.ok).toBe(true);
      if (listed.ok) {
        expect(listed.value.some((row) => row.id === created.value.id)).toBe(true);
      }

      const fetchImpl: typeof fetch = async () =>
        new Response('ok', { status: 200 });
      const dispatched = await dispatchPostback({
        postback_config_id: created.value.id,
        event_type: 'lead.sold',
        event_id: `evt_live_${stamp}`,
        external_lead_id: `LEAD_${stamp}`,
        context: { click_id: `clk_${stamp}`, event_id: `evt_live_${stamp}` },
        fetchImpl,
      });
      expect(dispatched.ok).toBe(true);
      if (!dispatched.ok) return;
      expect(dispatched.value.outcome).toBe('success');

      const { data: logRow } = await supabase
        .from('postback_logs')
        .select('id, outcome, idempotency_key')
        .eq('id', dispatched.value.id)
        .maybeSingle();
      expect(logRow?.outcome).toBe('success');

      const logs = await listPostbackLogs({
        affiliate_id: AFFILIATE_ID,
        q: `evt_live_${stamp}`,
      });
      expect(logs.ok && logs.value.some((row) => row.id === dispatched.value.id)).toBe(
        true,
      );

      const link = await generateTrackingLink(
        {
          base_url: 'https://go.example.com/offer',
          affiliate_id: AFFILIATE_ID,
          campaign_id: campaignId,
          sub1: 'live-smoke',
          click_id: `clk_track_${stamp}`,
        },
        'system',
      );
      expect(link.ok).toBe(true);
      if (!link.ok) return;

      const { data: linkRow } = await supabase
        .from('tracking_link_generations')
        .select('id, affiliate_id, click_id, generated_url')
        .eq('id', link.value.id)
        .maybeSingle();
      expect(linkRow?.affiliate_id).toBe(AFFILIATE_ID);
      expect(linkRow?.click_id).toBe(`clk_track_${stamp}`);

      const listedLinks = await listTrackingLinks({ affiliate_id: AFFILIATE_ID });
      expect(
        listedLinks.ok && listedLinks.value.some((row) => row.id === link.value.id),
      ).toBe(true);
    },
    60_000,
  );
});
