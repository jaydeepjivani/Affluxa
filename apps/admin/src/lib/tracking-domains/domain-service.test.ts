import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { getRotatorMemoryStore } from '@affluxa/shared';
import { GET as redirectGet } from '@/app/r/[slug]/route';
import { createRotator, resolvePublicRedirect, upsertDestination } from '@/lib/rotators/rotator-service';
import { deleteRecord } from '@/lib/records/record-delete';
import { generateTrackingLink } from '@/lib/tracking/tracking-link-service';
import { TrackingDomainsScreen } from '@/app/tracking-domains/page';
import { domainClickBreakdown } from './click-stats';
import {
  activeTrackingHostsByCampaign,
  bindCampaignDomainForTests,
  createTrackingDomain,
  verifyTrackingDomain,
} from './domain-service';
import { memorySaveDomain, memorySetAssignment, resetTrackingDomainMemory } from './domain-store';

const ACTOR = '11111111-1111-4111-8111-111111111111';
const AFFILIATE = '22222222-2222-4222-8222-222222222222';
const CAMPAIGN = '33333333-3333-4333-8333-333333333333';

const passingProbes = {
  cname: async (host: string) => {
    const { memoryGetDomainByHost } = await import('./domain-store');
    const target = memoryGetDomainByHost(host)?.cname_target;
    return target ? [target] : [];
  },
  txt: async (host: string) => {
    const { memoryGetDomainByHost } = await import('./domain-store');
    return [memoryGetDomainByHost(host)?.verification_token ?? ''];
  },
  tls: async () => ({ status: 'pass' as const, detail: 'Certificate matches.' }),
  reachable: async () => ({ status: 'pass' as const, detail: 'Host answered the click route.' }),
};

describe('tracking domains', () => {
  beforeEach(() => {
    resetTrackingDomainMemory();
    getRotatorMemoryStore().reset();
  });

  it('verifies in one pass and only then becomes ready', async () => {
    const created = await createTrackingDomain({ hostname: 'go.brand.com', label: 'Brand' }, ACTOR);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.status).toBe('pending_dns');

    const failed = await verifyTrackingDomain(created.value.id, ACTOR, {
      ...passingProbes,
      cname: async () => ['other.example'],
    });
    expect(failed.ok && failed.value.status).toBe('pending_dns');
    expect(failed.ok && failed.value.check_report?.ready).toBe(false);

    const ready = await verifyTrackingDomain(created.value.id, ACTOR, passingProbes);
    expect(ready.ok && ready.value.status).toBe('active');
    expect(ready.ok && ready.value.check_report?.steps.every((step) => step.status === 'pass')).toBe(true);
  });

  it('counts a partner click on the assigned domain and redirects', async () => {
    const created = await createTrackingDomain({ hostname: 'go.brand.com' }, ACTOR);
    if (!created.ok) throw new Error(created.error);
    const ready = await verifyTrackingDomain(created.value.id, ACTOR, passingProbes);
    expect(ready.ok && ready.value.status).toBe('active');

    const rotator = await createRotator({ name: 'Solar', slug: 'solar', status: 'active', timezone: 'UTC' }, ACTOR);
    expect(rotator.ok).toBe(true);
    if (!rotator.ok) return;
    const dest = await upsertDestination(
      {
        rotator_id: rotator.value.id,
        landing_page_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        label: 'Offer',
        weight: 1,
        destination_url: 'https://offers.example/land',
      },
      ACTOR,
    );
    expect(dest.ok).toBe(true);

    bindCampaignDomainForTests(CAMPAIGN, created.value.id, 'solar');
    memorySetAssignment(AFFILIATE, CAMPAIGN, 'active');

    const wrong = await resolvePublicRedirect({
      slug: 'solar',
      requestHost: 'admin.example.com',
      searchParams: new URLSearchParams({ affiliate_id: AFFILIATE, campaign_id: CAMPAIGN }),
    });
    expect(wrong.ok).toBe(false);
    expect(getRotatorMemoryStore().clicks).toHaveLength(0);

    const hit = await resolvePublicRedirect({
      slug: 'solar',
      requestHost: 'go.brand.com',
      searchParams: new URLSearchParams({ affiliate_id: AFFILIATE, campaign_id: CAMPAIGN }),
    });
    expect(hit.ok).toBe(true);
    if (!hit.ok) return;
    expect(hit.redirect_url.startsWith('https://offers.example/land')).toBe(true);
    const click = getRotatorMemoryStore().clicks[0];
    expect(click?.tracking_domain_id).toBe(created.value.id);
    expect(click?.affiliate_id).toBe(AFFILIATE);

    const report = await domainClickBreakdown({ start: null, end: null });
    expect(report).toEqual([
      { tracking_domain_id: created.value.id, hostname: 'go.brand.com', clicks: 1, affiliates: 1, campaigns: 1 },
    ]);

    const probe = await redirectGet(new Request('https://go.brand.com/r/__affluxa_verify'), {
      params: Promise.resolve({ slug: '__affluxa_verify' }),
    });
    expect(probe.headers.get('x-affluxa-tracking')).toBe('probe');
    expect(getRotatorMemoryStore().clicks).toHaveLength(1);
  });

  it('locks generated links to the campaign domain and blocks delete while selected', async () => {
    const created = await createTrackingDomain({ hostname: 'go.brand.com' }, ACTOR);
    if (!created.ok) throw new Error(created.error);
    await verifyTrackingDomain(created.value.id, ACTOR, passingProbes);
    bindCampaignDomainForTests(CAMPAIGN, created.value.id, 'solar');

    const link = await generateTrackingLink(
      { base_url: 'https://evil.example/phish', affiliate_id: AFFILIATE, campaign_id: CAMPAIGN },
      ACTOR,
    );
    expect(link.ok).toBe(true);
    if (!link.ok) return;
    expect(link.value.generated_url.startsWith('https://go.brand.com/r/solar')).toBe(true);
    expect(link.value.generated_url).not.toContain('evil.example');

    const blocked = await deleteRecord('tracking-domains', created.value.id, { id: ACTOR, role: 'admin', affiliate_id: null });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.status).toBe(409);
  });

  it('returns the assigned tracking host and omits campaigns without one', async () => {
    const created = await createTrackingDomain({ hostname: 'go.brand.com' }, ACTOR);
    if (!created.ok) throw new Error(created.error);
    bindCampaignDomainForTests(CAMPAIGN, created.value.id, 'solar');
    await expect(activeTrackingHostsByCampaign([CAMPAIGN, '44444444-4444-4444-8444-444444444444'])).resolves.toEqual({
      [CAMPAIGN]: 'go.brand.com',
    });
  });

  it('replaces a placeholder CNAME target with the stable Vercel alias', async () => {
    const previous = process.env.AFFLUXA_TRACKING_CNAME_TARGET;
    delete process.env.AFFLUXA_TRACKING_CNAME_TARGET;
    try {
      const created = await createTrackingDomain({ hostname: 'go.remodelling.homes' }, ACTOR);
      if (!created.ok) throw new Error(created.error);
      memorySaveDomain({ ...created.value, cname_target: 'your_vercel_domain' });
      const ready = await verifyTrackingDomain(created.value.id, ACTOR, {
        ...passingProbes,
        cname: async () => ['affluxa-admin.vercel.app'],
      });
      expect(ready.ok).toBe(true);
      if (!ready.ok) return;
      expect(ready.value.cname_target).toBe('affluxa-admin.vercel.app');
      expect(ready.value.check_report?.steps.find((step) => step.id === 'cname')?.status).toBe('pass');
    } finally {
      if (previous == null) delete process.env.AFFLUXA_TRACKING_CNAME_TARGET;
      else process.env.AFFLUXA_TRACKING_CNAME_TARGET = previous;
    }
  });

  it('shows the domain list and the live verify control', async () => {
    const created = await createTrackingDomain({ hostname: 'go.brand.com', label: 'Brand' }, ACTOR);
    if (!created.ok) throw new Error(created.error);
    const html = renderToStaticMarkup(
      createElement(TrackingDomainsScreen, {
        user: { name: 'Ada', detail: 'admin' },
        brand: 'AFFLUXA',
        timezone: 'Asia/Calcutta',
        result: { ok: true, value: [created.value] },
      }),
    );
    expect(html).toContain('go.brand.com');
    expect(html).toContain('Not ready');
    expect(html).toContain('Add domain');
    expect(html).toContain('href="/tracking-domains/');
  });
});
