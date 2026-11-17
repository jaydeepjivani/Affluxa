import { describe, expect, it } from 'vitest';
import {
  effectiveWhatsAppOptIn,
  validateAffiliateNotificationWrite,
} from './affiliate-notifications';

describe('affiliate notification preferences', () => {
  it('validates E.164 numbers when enabling', () => {
    expect(
      validateAffiliateNotificationWrite({
        whatsapp_enabled: true,
        whatsapp_number: null,
      }).ok,
    ).toBe(false);
    expect(
      validateAffiliateNotificationWrite({
        whatsapp_enabled: true,
        whatsapp_number: '+15551234567',
      }).ok,
    ).toBe(true);
  });

  it('lets admin suspension override affiliate preference', () => {
    expect(
      effectiveWhatsAppOptIn({
        whatsapp_enabled: true,
        admin_suspended: true,
        verification_status: 'verified',
      }),
    ).toBe(false);
    expect(
      effectiveWhatsAppOptIn({
        whatsapp_enabled: true,
        admin_suspended: false,
        verification_status: 'verified',
      }),
    ).toBe(true);
  });
});
