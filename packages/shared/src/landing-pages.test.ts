import { describe, expect, it } from 'vitest';
import {
  isAssignableLandingPage,
  sanitizeLandingPageSearch,
  validateDestinationUrl,
  validateLandingPageWrite,
} from './landing-pages';

const campaignId = '11111111-1111-4111-8111-111111111111';

describe('landing page destination validation', () => {
  it('accepts public https destinations', () => {
    const result = validateDestinationUrl('https://offers.example.com/path?x=1');
    expect(result.ok).toBe(true);
  });

  it('rejects non-https, credentials and private hosts', () => {
    expect(validateDestinationUrl('http://offers.example.com').ok).toBe(false);
    expect(validateDestinationUrl('https://user:pass@example.com').ok).toBe(false);
    expect(validateDestinationUrl('https://127.0.0.1/x').ok).toBe(false);
    expect(validateDestinationUrl('https://192.168.1.10/x').ok).toBe(false);
    expect(validateDestinationUrl('https://localhost/x').ok).toBe(false);
  });
});

describe('landing page write validation', () => {
  it('accepts a valid approved page', () => {
    const result = validateLandingPageWrite({
      campaign_id: campaignId,
      label: 'US Offer A',
      destination_url: 'https://land.example.com/a',
      status: 'approved',
      labels: 'primary, us',
      health_status: 'healthy',
    });
    expect(result.ok).toBe(true);
  });

  it('blocks approving down destinations and invalid campaign ids', () => {
    expect(
      validateLandingPageWrite({
        campaign_id: campaignId,
        label: 'X',
        destination_url: 'https://land.example.com',
        status: 'approved',
        health_status: 'down',
      }).ok,
    ).toBe(false);
    expect(
      validateLandingPageWrite({
        campaign_id: 'bad',
        label: 'X',
        destination_url: 'https://land.example.com',
      }).ok,
    ).toBe(false);
  });

  it('gates assignment to approved non-down pages', () => {
    expect(
      isAssignableLandingPage({ status: 'approved', health_status: 'healthy' }),
    ).toBe(true);
    expect(
      isAssignableLandingPage({ status: 'draft', health_status: 'healthy' }),
    ).toBe(false);
    expect(
      isAssignableLandingPage({ status: 'approved', health_status: 'down' }),
    ).toBe(false);
  });

  it('sanitizes search input', () => {
    expect(sanitizeLandingPageSearch('a%,b')).toBe('a b');
  });
});
