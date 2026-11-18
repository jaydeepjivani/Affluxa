/**
 * Opt-in live smoke against staging Supabase.
 * Run: AFFLUXA_LIVE_STORE_TESTS=1 pnpm --filter admin exec vitest run src/lib/rotators/live-m04-smoke.test.ts
 */
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createServiceClient } from '@/lib/supabase/service';
import {
  createRotator,
  listRotators,
  resolvePublicRedirect,
  setDestinationParams,
  setRotatorStatus,
  upsertDestination,
} from './rotator-service';

const live = process.env.AFFLUXA_LIVE_STORE_TESTS === '1';

describe.runIf(live)('live M04 Supabase rotator smoke', () => {
  it(
    'persists rotator config and records redirect clicks',
    async () => {
    process.env.AFFLUXA_LIVE_STORE_TESTS = '1';
    process.env.AFFLUXA_FORCE_MEMORY_STORES = '0';
    delete process.env.AFFLUXA_FORCE_MEMORY_STORES;

    const supabase = createServiceClient();
    const campaignId = randomUUID();
    const landingPageId = randomUUID();
    const now = new Date().toISOString();

    const { error: campErr } = await supabase.from('campaigns').insert({
      id: campaignId,
      name: `Smoke campaign ${Date.now()}`,
      status: 'active',
      payout_currency: 'USD',
      payout_model: 'CPL',
      created_at: now,
      updated_at: now,
    });
    expect(campErr).toBeNull();

    const { error: lpErr } = await supabase.from('landing_pages').insert({
      id: landingPageId,
      campaign_id: campaignId,
      label: 'Smoke LP',
      destination_url: 'https://example.com/smoke-lp',
      status: 'approved',
      created_at: now,
      updated_at: now,
    });
    expect(lpErr).toBeNull();

    const slug = `smoke-m04-${Date.now()}`;
    const created = await createRotator(
      {
        name: 'M04 smoke rotator',
        slug,
        status: 'draft',
        timezone: 'UTC',
        campaign_ids: [campaignId],
      },
      '00000000-0000-4000-8000-000000000001',
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const activated = await setRotatorStatus(
      created.value.id,
      'active',
      '00000000-0000-4000-8000-000000000001',
    );
    expect(activated.ok).toBe(true);

    const dest = await upsertDestination(
      {
        rotator_id: created.value.id,
        landing_page_id: landingPageId,
        label: 'Primary',
        weight: 10,
        daily_cap: 100,
        status: 'active',
        is_fallback: false,
        sort_order: 0,
        destination_url: 'https://example.com/offer',
      },
      '00000000-0000-4000-8000-000000000001',
    );
    expect(dest.ok).toBe(true);
    if (!dest.ok) return;

    const params = await setDestinationParams(
      dest.value.id,
      [{ param_key: 'click', macro_template: '{click_id}' }],
      '00000000-0000-4000-8000-000000000001',
    );
    expect(params.ok).toBe(true);

    const listed = await listRotators({ q: slug });
    expect(listed.ok).toBe(true);
    if (listed.ok) {
      expect(listed.value.some((r) => r.slug === slug)).toBe(true);
    }

    const redirect = await resolvePublicRedirect({
      slug,
      searchParams: new URLSearchParams({ source: 'vitest-live' }),
      userAgent: 'vitest-live',
    });
    expect(redirect.ok).toBe(true);
    if (!redirect.ok) return;
    expect(redirect.redirect_url.startsWith('https://')).toBe(true);

    const { data: clickRow } = await supabase
      .from('rotator_clicks')
      .select('click_id, rotator_id, destination_id')
      .eq('click_id', redirect.click_id)
      .maybeSingle();
    expect(clickRow?.rotator_id).toBe(created.value.id);
    expect(clickRow?.destination_id).toBe(dest.value.id);
  },
    30_000,
  );
});
