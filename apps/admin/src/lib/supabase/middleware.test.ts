import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isPublicPath } from './middleware';

describe('admin auth route guards', () => {
  it('allows unauthenticated public auth paths', () => {
    expect(isPublicPath('/login')).toBe(true);
    expect(isPublicPath('/brand-asset/logo_login')).toBe(true);
    expect(isPublicPath('/reset-password')).toBe(true);
    expect(isPublicPath('/auth/callback')).toBe(true);
    expect(isPublicPath('/auth/callback/extra')).toBe(true);
  });

  it('allows HMAC-authenticated CI4 integration API without session cookies', () => {
    expect(isPublicPath('/api/v1/integration/health')).toBe(true);
    expect(isPublicPath('/api/v1/integration/leads')).toBe(true);
    expect(isPublicPath('/api/v1/integration/lead-events')).toBe(true);
  });

  it('allows bearer-authenticated CI4 integration API v2 without session cookies', () => {
    expect(isPublicPath('/api/v2/integration/health')).toBe(true);
    expect(isPublicPath('/api/v2/integration/leads')).toBe(true);
    expect(isPublicPath('/api/v2/integration/lead-events')).toBe(true);
  });

  it('allows public rotator redirect paths without session cookies', () => {
    expect(isPublicPath('/r')).toBe(true);
    expect(isPublicPath('/r/us-offers')).toBe(true);
  });

  it('keeps the edge middleware off the shared package barrel', () => {
    const source = readFileSync(new URL('./middleware.ts', import.meta.url), 'utf8');
    expect(source).not.toContain('@affluxa/shared');
    expect(source).toContain('tracking-host-gate');
  });

  it('blocks protected application paths', () => {
    expect(isPublicPath('/dashboard')).toBe(false);
    expect(isPublicPath('/')).toBe(false);
    expect(isPublicPath('/system/settings')).toBe(false);
    expect(isPublicPath('/api/affiliates')).toBe(false);
    expect(isPublicPath('/rotators')).toBe(false);
    expect(isPublicPath('/api/rotators')).toBe(false);
  });
});
