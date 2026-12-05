import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AssignmentPartnerLinks } from './assignment-partner-links';

const AFF = '11111111-1111-4111-8111-111111111111';
const CAMP = '22222222-2222-4222-8222-222222222222';

describe('AssignmentPartnerLinks', () => {
  it('shows the rotator link with real ids, sub-id macros, and a copy control', () => {
    const html = renderToStaticMarkup(
      createElement(AssignmentPartnerLinks, {
        affiliateId: AFF,
        campaignId: CAMP,
        origin: 'https://admin.example.com',
        offers: [{ id: 'r1', name: 'RH-Roofing-JJ', slug: 'rh-roofing-jj', campaign_id: CAMP }],
      }),
    );
    expect(html).toContain(`affiliate_id=${AFF}`);
    expect(html).toContain(`campaign_id=${CAMP}`);
    expect(html).toContain('subid1={sub1}');
    expect(html).toContain('Copy link');
    expect(html).toContain('aria-label="Copy partner link for RH-Roofing-JJ"');
    expect(html).not.toContain('click_id=');
    expect(html).toContain('https://admin.example.com/r/rh-roofing-jj?');
  });

  it('uses 9-digit public codes when the records have them', () => {
    const html = renderToStaticMarkup(
      createElement(AssignmentPartnerLinks, {
        affiliateId: AFF,
        campaignId: CAMP,
        affiliateCode: '482910337',
        campaignCode: '109284756',
        origin: 'https://admin.example.com',
        offers: [{ id: 'r1', name: 'RH-Roofing-JJ', slug: 'rh-roofing-jj', campaign_id: CAMP }],
      }),
    );
    expect(html).toContain('affiliate_id=482910337');
    expect(html).toContain('campaign_id=109284756');
    expect(html).not.toContain(AFF);
  });

  it('uses the campaign tracking domain when one is assigned', () => {
    const html = renderToStaticMarkup(
      createElement(AssignmentPartnerLinks, {
        affiliateId: AFF,
        campaignId: CAMP,
        origin: 'https://YOUR_VERCEL_DOMAIN',
        trackingHost: 'go.remodelling.homes',
        offers: [{ id: 'r1', name: 'RH-Roofing-JJ', slug: 'rh-roofing-jj', campaign_id: CAMP }],
      }),
    );
    expect(html).toContain('https://go.remodelling.homes/r/rh-roofing-jj?');
    expect(html).not.toContain('YOUR_VERCEL_DOMAIN');
  });

  it('explains when the campaign has no active rotator', () => {
    const html = renderToStaticMarkup(
      createElement(AssignmentPartnerLinks, { affiliateId: AFF, campaignId: CAMP, origin: '', offers: [] }),
    );
    expect(html).toContain('No active rotator is attached');
  });
});
