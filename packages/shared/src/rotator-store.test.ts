import { describe, expect, it } from 'vitest';
import { analyticsReconciles } from './rotator-analytics';
import { RotatorMemoryStore } from './rotator-store';

const landingA = '11111111-1111-4111-8111-111111111111';
const landingB = '22222222-2222-4222-8222-222222222222';
const landingFb = '33333333-3333-4333-8333-333333333333';
const campaignId = '44444444-4444-4444-8444-444444444444';
const affiliateId = '55555555-5555-4555-8555-555555555555';

describe('M04.3 redirect attribution + M04.7 analytics', () => {
  it('creates unique click IDs and preserves attribution through redirect', () => {
    const store = new RotatorMemoryStore();
    const rotator = store.createRotator({
      name: 'Primary',
      slug: 'primary',
      status: 'active',
      timezone: 'UTC',
      campaign_ids: [campaignId],
    });
    expect(rotator.ok).toBe(true);
    if (!rotator.ok) return;

    store.addDestination({
      rotator_id: rotator.value.id,
      landing_page_id: landingA,
      label: 'A',
      weight: 1,
      destination_url: 'https://land.example.com/a',
    });
    store.setDestinationParams(
      [...store.destinations.values()][0].id,
      [
        { param_key: 'click', macro_template: '{click_id}' },
        { param_key: 'aff', macro_template: '{affiliate_id}' },
        { param_key: 'rot', macro_template: '{rotator_id}' },
      ],
    );

    const first = store.resolveRedirect({
      slug: 'primary',
      affiliate_id: affiliateId,
      campaign_id: campaignId,
      source: 'meta',
    });
    const second = store.resolveRedirect({
      slug: 'primary',
      affiliate_id: affiliateId,
      campaign_id: campaignId,
    });
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok || !first.click || !second.click) return;

    expect(first.click.click_id).not.toBe(second.click.click_id);
    const url = new URL(first.redirect_url!);
    expect(url.searchParams.get('click')).toBe(first.click.click_id);
    expect(url.searchParams.get('aff')).toBe(affiliateId);
    expect(url.searchParams.get('rot')).toBe(rotator.value.short_code);
    expect(rotator.value.short_code).toMatch(/^[1-9][0-9]{8}$/);
    expect(first.click.rotator_id).toBe(rotator.value.id);
    expect(first.click.affiliate_id).toBe(affiliateId);
    expect(first.click.campaign_id).toBe(campaignId);
  });

  it('tracks fallback separately and reconciles analytics', async () => {
    const store = new RotatorMemoryStore();
    const rotator = store.createRotator({
      name: 'Capped',
      slug: 'capped',
      status: 'active',
      timezone: 'UTC',
    });
    if (!rotator.ok) throw new Error('create failed');

    const a = store.addDestination({
      rotator_id: rotator.value.id,
      landing_page_id: landingA,
      label: 'A',
      weight: 10,
      daily_cap: 1,
      destination_url: 'https://land.example.com/a',
    });
    const b = store.addDestination({
      rotator_id: rotator.value.id,
      landing_page_id: landingB,
      label: 'B',
      weight: 10,
      daily_cap: 1,
      destination_url: 'https://land.example.com/b',
    });
    const fb = store.addDestination({
      rotator_id: rotator.value.id,
      landing_page_id: landingFb,
      label: 'Fallback',
      weight: 1,
      is_fallback: true,
      destination_url: 'https://land.example.com/fb',
    });
    if (!a.ok || !b.ok || !fb.ok) throw new Error('dest create failed');

    // Exhaust caps via accepted events.
    await store.caps.applyAcceptedEvent(
      {
        integration_id: 'int',
        external_lead_id: 'L1',
        event_id: 'E1',
        event_type: 'lead.accepted',
        rotator_id: rotator.value.id,
        destination_id: a.value.id,
        occurred_at: '2026-11-17T10:00:00.000Z',
        timezone: 'UTC',
      },
      { destinationDailyCap: 1 },
    );
    await store.caps.applyAcceptedEvent(
      {
        integration_id: 'int',
        external_lead_id: 'L2',
        event_id: 'E2',
        event_type: 'lead.accepted',
        rotator_id: rotator.value.id,
        destination_id: b.value.id,
        occurred_at: '2026-11-17T10:00:00.000Z',
        timezone: 'UTC',
      },
      { destinationDailyCap: 1 },
    );

    const redirect = store.resolveRedirect({
      slug: 'capped',
      now: '2026-11-17T11:00:00.000Z',
    });
    expect(redirect.ok).toBe(true);
    if (!redirect.ok || !redirect.click) return;
    expect(redirect.used_fallback).toBe(true);
    expect(redirect.click.is_fallback).toBe(true);

    // Fallback accepted must not receive regular-cap credit.
    const fbCap = await store.caps.applyAcceptedEvent({
      integration_id: 'int',
      external_lead_id: 'L3',
      event_id: 'E3',
      event_type: 'lead.accepted',
      rotator_id: rotator.value.id,
      destination_id: fb.value.id,
      is_fallback: true,
      occurred_at: '2026-11-17T11:05:00.000Z',
      timezone: 'UTC',
    });
    expect(fbCap).toBe('skipped');

    const summary = store.analytics(rotator.value.id, '2026-11-17');
    expect(summary).not.toBeNull();
    if (!summary) return;
    expect(summary.fallback_clicks).toBe(1);
    expect(summary.total_accepted).toBe(2);
    expect(analyticsReconciles(summary)).toBe(true);
  });
});
