import { describe, expect, it } from 'vitest';
import { homeFor, roleKind, safeNextFor } from './home-route';

describe('shared login routing', () => {
  it('maps roles to homes', () => {
    expect(roleKind('super_admin')).toBe('admin');
    expect(roleKind('admin')).toBe('admin');
    expect(roleKind('employee')).toBe('admin');
    expect(roleKind('affiliate')).toBe('affiliate');
    expect(roleKind('viewer')).toBeNull();
    expect(homeFor('admin')).toBe('/dashboard');
    expect(homeFor('affiliate')).toBe('/portal/dashboard');
  });

  it('keeps each role inside its own area and blocks open redirects', () => {
    expect(safeNextFor('admin', '/leads')).toBe('/leads');
    expect(safeNextFor('admin', '/portal/links')).toBe('/dashboard');
    expect(safeNextFor('affiliate', '/portal/links')).toBe('/portal/links');
    expect(safeNextFor('affiliate', '/leads')).toBe('/portal/dashboard');
    expect(safeNextFor('affiliate', '/portalx')).toBe('/portal/dashboard');
    expect(safeNextFor('admin', '//evil.example')).toBe('/dashboard');
    expect(safeNextFor('admin', 'https://evil.example')).toBe('/dashboard');
    expect(safeNextFor('affiliate', '/login')).toBe('/portal/dashboard');
    expect(safeNextFor('admin', '')).toBe('/dashboard');
    expect(safeNextFor('admin', '/\\evil.example')).toBe('/dashboard');
    expect(safeNextFor('admin', '/\t/evil.example')).toBe('/dashboard');
    expect(safeNextFor('admin', '/%5Cevil.example')).toBe('/dashboard');
    expect(safeNextFor('admin', '/%2F%2Fevil.example')).toBe('/dashboard');
    expect(safeNextFor('affiliate', '/portal/../leads')).toBe('/portal/dashboard');
    expect(safeNextFor('admin', '/leads?status=new')).toBe('/leads?status=new');
  });
});
