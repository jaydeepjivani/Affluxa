import { describe, expect, it } from 'vitest';
import {
  followPartnerLink,
  macroFills,
  postbackContextFromInbound,
  templateWarnings,
  type InboundTracking,
} from './follow-partner-link';

const HOSTS = ['go.affluxa.test'];
const AFF = '11111111-1111-4111-8111-111111111111';
const CMP = '22222222-2222-4222-8222-222222222222';

function redirectTo(location: string, status = 302): Promise<Response> {
  return Promise.resolve(new Response(null, { status, headers: { location } }));
}

describe('follow a partner tracking link', () => {
  it('stops on the Affluxa hop and keeps their click id', async () => {
    const landed = `https://go.affluxa.test/r/roof?affiliate_id=${AFF}&campaign_id=${CMP}&sub1=nw_clk_99102&sub2=fb&source=meta`;
    const fetchImpl = (() => redirectTo(landed)) as typeof fetch;
    const followed = await followPartnerLink('https://track.partner.example/click?offer=8841', HOSTS, fetchImpl);
    expect(followed.ok).toBe(true);
    if (!followed.ok) return;
    expect(followed.direct).toBe(false);
    expect(followed.hops).toHaveLength(2);
    expect(followed.hops[1]?.status).toBeNull();
    expect(followed.inbound.slug).toBe('roof');
    expect(followed.inbound.subid).toBe('nw_clk_99102');
    expect(followed.inbound.subid1).toBe('fb');
    expect(followed.inbound.source).toBe('meta');
  });

  it('does not request a link that is already ours', async () => {
    let called = 0;
    const fetchImpl = (() => {
      called += 1;
      return redirectTo('https://evil.example/');
    }) as typeof fetch;
    const followed = await followPartnerLink(
      `https://go.affluxa.test/r/roof?affiliate_id=${AFF}&sub1=nw_clk_99102`,
      HOSTS,
      fetchImpl,
    );
    expect(called).toBe(0);
    expect(followed.ok).toBe(true);
    if (!followed.ok) return;
    expect(followed.direct).toBe(true);
    expect(followed.inbound.subid).toBe('nw_clk_99102');
  });

  it('blocks a private redirect and a link that never reaches Affluxa', async () => {
    const blocked = await followPartnerLink('https://track.partner.example/click', HOSTS, (() =>
      redirectTo('http://127.0.0.1/admin')) as typeof fetch);
    expect(blocked.ok).toBe(false);
    if (blocked.ok) return;
    expect(blocked.error).toContain('blocked');

    const html = await followPartnerLink('https://track.partner.example/click', HOSTS, (() =>
      Promise.resolve(new Response('flagged by fraud monitoring', { status: 200 }))) as typeof fetch);
    expect(html.ok).toBe(false);
    if (html.ok) return;
    expect(html.error).toContain('https://track.partner.example/click');
    expect(html.error).toContain('flagged');
  });

  it('fills postback macros from the live click mapping', () => {
    const inbound: InboundTracking = {
      href: 'https://go.affluxa.test/r/roof',
      slug: 'roof',
      affiliate_ref: AFF,
      campaign_ref: CMP,
      subid: 'nw_clk_99102',
      subid1: 'fb',
      subid2: null,
      subid3: null,
      source: 'meta',
      params: [],
    };
    const context = postbackContextFromInbound(inbound, {
      affluxaClickId: 'clk_preview',
      affiliateId: AFF,
      campaignId: CMP,
      eventId: 'test_1',
      externalLeadId: 'test-1',
      status: 'sold',
      payout: 1,
      currency: 'USD',
      timestamp: '0',
    });
    expect(context.sub1).toBe('fb');
    expect(context.click_id).toBe('clk_preview');
    const fills = macroFills(inbound, context);
    expect(fills.find((row) => row.macro === '{sub1}')?.value).toBe('fb');
    expect(templateWarnings('https://track.partner.example/pb?click={sub1}', inbound)[0]).toContain('sub2');
    expect(templateWarnings('https://track.partner.example/pb?click={click_id}', inbound)[0]).toContain('Affluxa');
  });
});
