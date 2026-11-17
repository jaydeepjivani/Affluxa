import { describe, expect, it } from 'vitest';
import {
  canTransitionCampaignStatus,
  roleHasPermission,
  validateCampaignWrite,
} from '@affluxa/shared';

describe('M02.2 campaign admin domain rules', () => {
  it('requires campaigns.manage for admin mutations', () => {
    expect(roleHasPermission('admin', 'campaigns.manage')).toBe(true);
    expect(roleHasPermission('affiliate', 'campaigns.manage')).toBe(false);
  });

  it('covers lifecycle validation before persistence', () => {
    expect(validateCampaignWrite({ name: '', status: 'draft' }).ok).toBe(false);
    expect(canTransitionCampaignStatus('active', 'archived')).toBe(true);
    expect(canTransitionCampaignStatus('archived', 'draft')).toBe(false);
  });
});
