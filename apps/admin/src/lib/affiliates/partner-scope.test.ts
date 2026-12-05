import { describe, expect, it } from 'vitest';
import { affiliateListGate, retainAffiliateRows, type PartnerScope } from './partner-scope';

const assigned: PartnerScope = {
  mode: 'assigned',
  managerId: 'emp-1',
  affiliateIds: ['aff-a', 'aff-b'],
};

describe('partner scope', () => {
  it('lets admin and super admin request any partner', () => {
    expect(affiliateListGate({ mode: 'all' }, 'aff-z')).toEqual({ kind: 'eq', id: 'aff-z' });
    expect(affiliateListGate({ mode: 'all' })).toEqual({ kind: 'all' });
  });

  it('limits an employee to partners they manage', () => {
    expect(affiliateListGate(assigned)).toEqual({ kind: 'in', ids: ['aff-a', 'aff-b'] });
    expect(affiliateListGate(assigned, 'aff-a')).toEqual({ kind: 'eq', id: 'aff-a' });
    expect(affiliateListGate(assigned, 'aff-z')).toEqual({ kind: 'empty' });
    expect(affiliateListGate({ mode: 'assigned', managerId: 'emp-1', affiliateIds: [] })).toEqual({ kind: 'empty' });
  });

  it('drops rows that belong to another manager', () => {
    const rows = retainAffiliateRows(assigned, [{ affiliate_id: 'aff-a' }, { affiliate_id: 'aff-z' }, { affiliate_id: null }], (row) => row.affiliate_id);
    expect(rows).toEqual([{ affiliate_id: 'aff-a' }]);
    expect(retainAffiliateRows({ mode: 'all' }, [{ affiliate_id: 'aff-z' }], (row) => row.affiliate_id)).toEqual([
      { affiliate_id: 'aff-z' },
    ]);
  });
});
