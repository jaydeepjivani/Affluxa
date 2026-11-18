import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret } from './secret-crypto';

describe('integration secret crypto', () => {
  it('round-trips secrets with AES-GCM', () => {
    const secret = 'affluxa_sk_test_secret_value_only_in_unit_test';
    const encrypted = encryptSecret(secret, 'unit-test-key-material');
    expect(encrypted.startsWith('v1.')).toBe(true);
    expect(encrypted).not.toContain(secret);
    expect(decryptSecret(encrypted, 'unit-test-key-material')).toBe(secret);
  });
});
