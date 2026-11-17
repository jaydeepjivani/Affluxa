import { describe, expect, it } from 'vitest';
import {
  maskPhoneForLog,
  toWhatsAppSettingsPublic,
  validateWhatsAppSettingsWrite,
} from './whatsapp-settings';

describe('whatsapp settings', () => {
  it('validates https api url and never requires returning secrets', () => {
    expect(
      validateWhatsAppSettingsWrite({
        instance_id: '123',
        api_url: 'http://insecure.example',
        is_enabled: true,
      }).ok,
    ).toBe(false);
    const ok = validateWhatsAppSettingsWrite({
      instance_id: '123',
      api_url: 'https://api.green-api.com/',
      api_token: 'token-value-here',
      is_enabled: true,
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.value.api_url).toBe('https://api.green-api.com');
    }
  });

  it('public projection omits encrypted token material', () => {
    const pub = toWhatsAppSettingsPublic({
      id: 's1',
      instance_id: 'inst',
      api_url: 'https://api.green-api.com',
      token_encrypted: 'v1.xxx',
      token_last4: '6789',
      webhook_secret_hash: 'abc',
      connection_status: 'connected',
      last_tested_at: null,
      last_error_redacted: null,
      is_enabled: true,
      updated_at: new Date().toISOString(),
    });
    expect(pub.has_token).toBe(true);
    expect(pub.token_last4).toBe('6789');
    expect(JSON.stringify(pub)).not.toMatch(/v1\.xxx/);
    expect(JSON.stringify(pub)).not.toMatch(/webhook_secret_hash/);
  });

  it('masks phone numbers for logs', () => {
    expect(maskPhoneForLog('+15551234567')).toBe('***4567');
  });
});
