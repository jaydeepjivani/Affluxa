import { describe, expect, it } from 'vitest';
import { isShortCode, mintShortCode, publicTrackingRef } from './short-codes';

describe('short public codes', () => {
  it('accepts a 9-digit code and rejects UUIDs, blanks, and leading zeros', () => {
    expect(isShortCode('123456789')).toBe(true);
    expect(isShortCode('012345678')).toBe(false);
    expect(isShortCode('12345678')).toBe(false);
    expect(isShortCode('1234567890')).toBe(false);
    expect(isShortCode('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')).toBe(false);
  });

  it('prefers the short code in a tracking URL', () => {
    const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    expect(publicTrackingRef(id, '482910337')).toBe('482910337');
    expect(publicTrackingRef(id, 'nope')).toBe(id);
    expect(publicTrackingRef(id, null)).toBe(id);
  });

  it('mints unique 9-digit codes', () => {
    const first = mintShortCode();
    const second = mintShortCode([first]);
    expect(isShortCode(first)).toBe(true);
    expect(isShortCode(second)).toBe(true);
    expect(second).not.toBe(first);
  });
});
