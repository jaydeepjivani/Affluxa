import { describe, expect, it } from 'vitest';
import {
  isReservedInternalKey,
  validateParameterMappingWrite,
  validateParameterProfileWrite,
} from './campaign-parameters';

const campaignId = '11111111-1111-4111-8111-111111111111';
const profileId = '22222222-2222-4222-8222-222222222222';

describe('campaign parameter validation', () => {
  it('accepts valid profile and mapping', () => {
    expect(
      validateParameterProfileWrite({
        campaign_id: campaignId,
        name: 'Default',
        status: 'active',
      }).ok,
    ).toBe(true);
    expect(
      validateParameterMappingWrite({
        profile_id: profileId,
        source_key: 'click_id',
        destination_param: 'cid',
        macro_template: '{click_id}',
      }).ok,
    ).toBe(true);
  });

  it('protects reserved/internal keys and macros', () => {
    expect(isReservedInternalKey('lead_email')).toBe(true);
    expect(isReservedInternalKey('service_role')).toBe(true);
    expect(
      validateParameterMappingWrite({
        profile_id: profileId,
        source_key: 'click_id',
        destination_param: 'internal_token',
      }).ok,
    ).toBe(false);
    expect(
      validateParameterMappingWrite({
        profile_id: profileId,
        source_key: 'sub1',
        destination_param: 's1',
        macro_template: '{lead_email}',
      }).ok,
    ).toBe(false);
  });
});
