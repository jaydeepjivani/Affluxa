import { describe, expect, it } from 'vitest';
import {
  isReservedInternalKey,
  roleHasPermission,
  validateParameterMappingWrite,
} from '@affluxa/shared';

describe('M02.5 parameter service domain rules', () => {
  it('requires campaigns.manage', () => {
    expect(roleHasPermission('admin', 'campaigns.manage')).toBe(true);
  });

  it('rejects reserved destination keys', () => {
    expect(isReservedInternalKey('dynamic_fields')).toBe(true);
    expect(
      validateParameterMappingWrite({
        profile_id: '22222222-2222-4222-8222-222222222222',
        source_key: 'sub1',
        destination_param: 'secret',
      }).ok,
    ).toBe(false);
  });
});
