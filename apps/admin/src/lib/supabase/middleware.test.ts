import { describe, expect, it } from 'vitest';
import { isPublicPath } from './middleware';

describe('admin auth route guards', () => {
  it('allows unauthenticated public auth paths', () => {
    expect(isPublicPath('/login')).toBe(true);
    expect(isPublicPath('/reset-password')).toBe(true);
    expect(isPublicPath('/auth/callback')).toBe(true);
    expect(isPublicPath('/auth/callback/extra')).toBe(true);
  });

  it('blocks protected application paths', () => {
    expect(isPublicPath('/dashboard')).toBe(false);
    expect(isPublicPath('/')).toBe(false);
    expect(isPublicPath('/system/settings')).toBe(false);
  });
});
