import { describe, expect, it } from 'vitest';
import type { AffiliateOwnLinks } from '@affluxa/shared';
import {
  MACRO_GUIDE,
  activeCampaignsDetail,
  builderBase,
  filterOwnLinks,
  sessionErrorText,
  toLinkVariant,
  urlParts,
  variantsByCampaign,
} from './links-view';

const AFF = '11111111-1111-4111-8111-111111111111';
const CMP = '22222222-2222-4222-8222-222222222222';
const CMP2 = '44444444-4444-4444-8444-444444444444';
const URL_ = `https://go.example.com/t/${CMP}?lp=a&affiliate_id=${AFF}&campaign_id=${CMP}&click_id=clk_abc`;

const links: AffiliateOwnLinks = {
  campaigns: [
    {
      kind: 'campaign',
      campaign_id: CMP,
      campaign_name: 'Solar NL',
      campaign_status: 'active',
      assignment_status: 'active',
      tracking_url: URL_,
      click_id: 'clk_abc',
      macros_guidance: [],
    },
  ],
  rotators: [
    {
      kind: 'rotator',
      rotator_id: 'r1',
      rotator_name: 'Energy mix',
      rotator_slug: 'energy-mix',
      campaign_id: CMP,
      campaign_name: 'Solar NL',
      public_url: 'https://go.example.com/r/energy-mix',
    },
  ],
};

describe('portal links view', () => {
  it('formats the company detail line', () => {
    expect(activeCampaignsDetail(1, 'EUR')).toBe('1 active campaign · EUR');
    expect(activeCampaignsDetail(3, 'EUR')).toBe('3 active campaigns · EUR');
  });

  it('filters by campaign or rotator name', () => {
    expect(filterOwnLinks(links, '').campaigns).toHaveLength(1);
    expect(filterOwnLinks(links, 'energy')).toEqual({ campaigns: [], rotators: links.rotators });
    expect(filterOwnLinks(links, 'SOLAR').campaigns).toHaveLength(1);
    expect(filterOwnLinks(links, 'nope')).toEqual({ campaigns: [], rotators: [] });
  });

  it('splits URLs and marks locked params', () => {
    const parts = urlParts(URL_);
    expect(parts?.base).toBe(`https://go.example.com/t/${CMP}`);
    expect(parts?.parts.map((p) => [p.key, p.locked])).toEqual([
      ['lp', false],
      ['affiliate_id', true],
      ['campaign_id', true],
      ['click_id', true],
    ]);
    expect(urlParts('not a url')).toBeNull();
  });

  it('derives the builder preview base from the campaign link', () => {
    expect(builderBase(`${URL_}&sub1=x`)).toEqual({
      base_url: `https://go.example.com/t/${CMP}?lp=a`,
      affiliate_id: AFF,
      campaign_id: CMP,
    });
    expect(builderBase('https://go.example.com/t/x')).toBeNull();
    expect(builderBase('nope')).toBeNull();
  });

  it('narrows and groups generated links per campaign', () => {
    const rec = (id: string, campaign_id: string, created_at: string, params: Record<string, string> = {}) => ({
      id,
      affiliate_id: AFF,
      campaign_id,
      generated_url: `https://go.example.com/?click_id=${id}`,
      click_id: `clk_${id}`,
      params,
      created_at,
    });
    expect(toLinkVariant({ id: 'x' })).toBeNull();
    expect(toLinkVariant(rec('a', CMP, '2026-11-01T00:00:00Z', { sub1: 'fb', affiliate_id: AFF }))?.tags).toEqual(['sub1=fb']);
    const grouped = variantsByCampaign(
      [rec('a', CMP, '2026-11-01T00:00:00Z'), rec('b', CMP, '2026-11-03T00:00:00Z'), rec('c', CMP, '2026-11-02T00:00:00Z'), rec('d', CMP2, '2026-11-02T00:00:00Z'), null],
      2,
    );
    expect(grouped[CMP].total).toBe(3);
    expect(grouped[CMP].items.map((v) => v.id)).toEqual(['b', 'c']);
    expect(grouped[CMP2].items).toHaveLength(1);
    expect(variantsByCampaign('nope')).toEqual({});
  });

  it('splits the shared macro guidance and words session errors', () => {
    expect(MACRO_GUIDE[0].term).toBe('sub1 / sub2 / sub3 / sub4 / sub5');
    expect(MACRO_GUIDE.at(-1)?.term).toBe('');
    expect(sessionErrorText('FORBIDDEN')).toMatch(/not allowed/);
    expect(sessionErrorText('Campaign is not actively assigned to this affiliate.')).toBe('Campaign is not actively assigned to this affiliate.');
  });
});
