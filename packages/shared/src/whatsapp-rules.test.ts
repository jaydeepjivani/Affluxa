import { describe, expect, it } from 'vitest';
import { evaluateNotificationEligibility } from './whatsapp-rules';
import type { AffiliateNotificationSettings } from './affiliate-notifications';
import type { NotificationRule } from './whatsapp-rules';

const settings: AffiliateNotificationSettings = {
  affiliate_id: 'aff1',
  whatsapp_enabled: true,
  whatsapp_number: '+15551234567',
  verification_status: 'verified',
  admin_suspended: false,
  event_preferences: { 'lead.sold': true },
  updated_at: new Date().toISOString(),
};

const rule: NotificationRule = {
  id: 'r1',
  name: 'sold',
  event_type: 'lead.sold',
  enabled: true,
  template_id: '00000000-0000-4000-8000-000000000099',
  campaign_ids: [],
  require_verified: true,
  require_opt_in: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe('notification eligibility', () => {
  it('only eligible sold events match', () => {
    const ok = evaluateNotificationEligibility({
      event_type: 'lead.sold',
      affiliate_id: 'aff1',
      campaign_id: 'camp1',
      settings,
      rules: [rule],
      provider_enabled: true,
    });
    expect(ok.eligible).toBe(true);

    const rejected = evaluateNotificationEligibility({
      event_type: 'lead.accepted',
      affiliate_id: 'aff1',
      campaign_id: 'camp1',
      settings,
      rules: [rule],
      provider_enabled: true,
    });
    expect(rejected.eligible).toBe(false);
  });

  it('respects campaign eligibility filters', () => {
    const scoped: NotificationRule = {
      ...rule,
      campaign_ids: ['camp-allowed'],
    };
    expect(
      evaluateNotificationEligibility({
        event_type: 'lead.sold',
        affiliate_id: 'aff1',
        campaign_id: 'camp-other',
        settings,
        rules: [scoped],
        provider_enabled: true,
      }).eligible,
    ).toBe(false);
    expect(
      evaluateNotificationEligibility({
        event_type: 'lead.sold',
        affiliate_id: 'aff1',
        campaign_id: 'camp-allowed',
        settings,
        rules: [scoped],
        provider_enabled: true,
      }).eligible,
    ).toBe(true);
  });
});
