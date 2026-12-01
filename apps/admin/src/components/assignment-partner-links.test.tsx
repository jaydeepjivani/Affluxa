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
  });

  it('explains when the campaign has no active rotator', () => {
    const html = renderToStaticMarkup(
      createElement(AssignmentPartnerLinks, { affiliateId: AFF, campaignId: CAMP, origin: '', offers: [] }),
    );
    expect(html).toContain('No active rotator is attached');
  });
});
