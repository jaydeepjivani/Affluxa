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

  it('treats a blank copy source as no copy and rejects a bad id', () => {
    const blank = validateParameterProfileWrite({
      campaign_id: campaignId,
      name: 'Default',
      source_profile_id: '  ',
    });
    expect(blank.ok && blank.value.source_profile_id).toBeUndefined();
    expect(
      validateParameterProfileWrite({
        campaign_id: campaignId,
        name: 'Default',
        source_profile_id: 'not-a-uuid',
      }),
    ).toEqual({ ok: false, error: 'source_profile_id must be a valid UUID.' });
    const copied = validateParameterProfileWrite({
      campaign_id: campaignId,
      name: 'Default',
      source_profile_id: profileId,
    });
    expect(copied.ok && copied.value.source_profile_id).toBe(profileId);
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
