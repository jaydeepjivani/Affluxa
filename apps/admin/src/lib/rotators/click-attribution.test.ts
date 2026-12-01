import { describe, expect, it } from 'vitest';
import { normalizeOptionalUuid, resolveRotatorClickCampaignId } from './click-attribution';

const CAMPAIGN = '22222222-2222-4222-8222-222222222222';
const OTHER = '33333333-3333-4333-8333-333333333333';

describe('rotator click campaign attribution', () => {
  it('drops values that are not campaign uuids', () => {
    expect(normalizeOptionalUuid('')).toBeNull();
    expect(normalizeOptionalUuid('{campaign_id}')).toBeNull();
    expect(normalizeOptionalUuid(CAMPAIGN.toUpperCase())).toBe(CAMPAIGN);
  });

  it('keeps a campaign id that is attached to the rotator', () => {
    expect(resolveRotatorClickCampaignId(CAMPAIGN, { exists: false, attachedCampaignIds: [CAMPAIGN, OTHER] })).toBe(CAMPAIGN);
  });

  it('uses the rotator’s only campaign when the query id is not a campaign row', () => {
    expect(
      resolveRotatorClickCampaignId('44444444-4444-4444-8444-444444444444', {
        exists: false,
        attachedCampaignIds: [CAMPAIGN],
      }),
    ).toBe(CAMPAIGN);
  });

  it('stores null when several campaigns are attached and the query id is unknown', () => {
    expect(
      resolveRotatorClickCampaignId('44444444-4444-4444-8444-444444444444', {
        exists: false,
        attachedCampaignIds: [CAMPAIGN, OTHER],
      }),
    ).toBeNull();
  });
});
