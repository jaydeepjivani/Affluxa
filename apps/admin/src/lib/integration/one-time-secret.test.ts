import { describe, expect, it } from 'vitest';
import { consumeOneTimeSecret, stashOneTimeSecret } from './one-time-secret';

describe('one-time secret stash', () => {
  it('returns secret once and never via reusable token', () => {
    const token = stashOneTimeSecret('affluxa_sk_unit_only', 'ik_unit');
    expect(token.startsWith('ots_')).toBe(true);
    expect(token.includes('affluxa_sk_')).toBe(false);

    const first = consumeOneTimeSecret(token);
    expect(first).toEqual({ secret: 'affluxa_sk_unit_only', keyId: 'ik_unit' });
    expect(consumeOneTimeSecret(token)).toBeNull();
  });
});
