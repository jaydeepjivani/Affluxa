import { describe, expect, it } from 'vitest';
import { hostAndPath, linkTags, previewTrackingLink, trackingInputError } from './tracking-link-view';

const AFF = '11111111-1111-4111-8111-111111111111';
const CMP = '22222222-2222-4222-8222-222222222222';

describe('tracking link view helpers', () => {
  it('splits hosts and lists optional params', () => {
    expect(hostAndPath('https://a.example/x/y?z=1')).toEqual({ host: 'a.example', path: '/x/y' });
    expect(hostAndPath('nope')).toEqual({ host: 'nope', path: '' });
    expect(linkTags({ affiliate_id: AFF, sub2: 'b', source: 'meta' })).toEqual(['sub2=b', 'source=meta']);
  });

  it('previews with locked params and reports overwritten ones', () => {
    expect(previewTrackingLink({ base_url: '', affiliate_id: AFF, campaign_id: CMP })).toEqual({ ok: false, empty: true, error: null });
    const preview = previewTrackingLink({ base_url: 'https://o.example/q?affiliate_id=evil', affiliate_id: AFF, campaign_id: CMP, sub1: 'fb' });
    expect(preview.ok).toBe(true);
    if (preview.ok) {
      expect(preview.base).toBe('https://o.example/q');
      expect(preview.overwritten).toEqual(['affiliate_id']);
      expect(preview.parts.find((p) => p.key === 'affiliate_id')).toMatchObject({ value: AFF, locked: true });
      expect(preview.parts.find((p) => p.key === 'click_id')).toMatchObject({ value: 'auto-generated', auto: true });
      expect(preview.parts.find((p) => p.key === 'sub1')).toMatchObject({ value: 'fb', locked: false });
    }
    const withHash = previewTrackingLink({ base_url: 'https://o.example/p#frag', affiliate_id: AFF, campaign_id: CMP });
    expect(withHash.ok && withHash.hash).toBe('#frag');
    const bad = previewTrackingLink({ base_url: 'ftp://x', affiliate_id: AFF, campaign_id: CMP });
    expect(bad).toEqual({ ok: false, empty: false, error: 'base_url must use http or https.' });
  });

  it('validates like the server', () => {
    expect(trackingInputError({ base_url: 'https://o.example', affiliate_id: AFF, campaign_id: CMP })).toBeNull();
    expect(trackingInputError({ base_url: 'https://o.example', affiliate_id: 'x', campaign_id: CMP })).toBe('affiliate_id must be a valid UUID.');
  });
});
