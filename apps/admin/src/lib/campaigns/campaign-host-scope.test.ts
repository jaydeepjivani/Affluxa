import { describe, expect, it } from 'vitest';
import { hostScopeForActor } from './campaign-host-scope';

describe('campaign host scope', () => {
  it('leaves admin and super admin unscoped', () => {
    expect(hostScopeForActor('admin', 'leads.adafftech.com')).toEqual({ mode: 'all' });
    expect(hostScopeForActor('super_admin', 'crm.adtekneka.com')).toEqual({ mode: 'all' });
    expect(hostScopeForActor(null, 'leads.adafftech.com')).toEqual({ mode: 'all' });
  });

  it('limits employees and partners to the request host', () => {
    expect(hostScopeForActor('employee', 'leads.adafftech.com')).toEqual({
      mode: 'host',
      hostname: 'leads.adafftech.com',
    });
    expect(hostScopeForActor('affiliate', 'crm.adtekneka.com')).toEqual({
      mode: 'host',
      hostname: 'crm.adtekneka.com',
    });
  });

  it('hides every campaign when the request host is not a company host', () => {
    expect(hostScopeForActor('employee', 'localhost')).toEqual({ mode: 'none' });
    expect(hostScopeForActor('affiliate', null)).toEqual({ mode: 'none' });
    expect(hostScopeForActor('employee', 'go.brand.com')).toEqual({ mode: 'none' });
  });
});
