import { describe, expect, it } from 'vitest';
import { isAssignableLandingPage } from '@affluxa/shared';
import { assignabilityChecks, breakdownUrl, parseLabelsPreview } from './landing-page-view';
import { landingPagePayloadFromForm } from './landing-page-payload';

describe('landing page view helpers', () => {
  it('assignability checks agree with isAssignableLandingPage', () => {
    for (const status of ['draft', 'approved', 'disabled', 'unhealthy']) {
      for (const health_status of ['unknown', 'healthy', 'degraded', 'down']) {
        const page = { status, health_status } as Parameters<typeof isAssignableLandingPage>[0];
        expect(assignabilityChecks(page).every((c) => c.ok)).toBe(isAssignableLandingPage(page));
      }
    }
  });

  it('breaks down a URL using the server rules', () => {
    const ok = breakdownUrl('https://offers.example.com/solar?aff={affiliate_id}&clk={click_id}&x={nope}');
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.host).toBe('offers.example.com');
      expect(ok.params.map((p) => p.key)).toEqual(['aff', 'clk', 'x']);
      expect(ok.unknownMacros).toEqual(['nope']);
      expect(ok.resolved).toContain('aff=aff_1042');
      expect(ok.resolved).toContain('clk=c_8f2a91');
    }
    expect(breakdownUrl('http://example.com/')).toEqual({ ok: false, error: 'destination_url must use https.' });
    expect(breakdownUrl('https://localhost/')).toEqual({ ok: false, error: 'destination_url must not target private/local hosts.' });
  });

  it('previews labels and builds the payload the actions always built', () => {
    expect(parseLabelsPreview('quiz, mobile,quiz , ,nl')).toEqual(['quiz', 'mobile', 'nl']);
    const fd = new FormData();
    fd.set('campaign_id', 'c');
    fd.set('label', 'L');
    fd.set('destination_url', 'https://x.example');
    expect(landingPagePayloadFromForm(fd)).toEqual({
      campaign_id: 'c',
      label: 'L',
      destination_url: 'https://x.example',
      status: 'draft',
      labels: '',
      health_status: 'unknown',
      health_checked_at: null,
      health_notes: '',
      external_landing_page_id: null,
    });
  });
});
