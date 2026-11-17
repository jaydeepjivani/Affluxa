import { describe, expect, it } from 'vitest';
import {
  roleHasPermission,
  validateAffiliateCampaignWrite,
} from '@affluxa/shared';

describe('M02.4 assignment domain rules', () => {
  it('requires campaigns.manage for assignment APIs', () => {
    expect(roleHasPermission('admin', 'campaigns.manage')).toBe(true);
    expect(roleHasPermission('affiliate', 'campaigns.manage')).toBe(false);
  });

  it('blocks reserved permission keys', () => {
    expect(
      validateAffiliateCampaignWrite({
        affiliate_id: '11111111-1111-4111-8111-111111111111',
        campaign_id: '22222222-2222-4222-8222-222222222222',
        permissions: { admin_access: true },
      }).ok,
    ).toBe(false);
  });
});
