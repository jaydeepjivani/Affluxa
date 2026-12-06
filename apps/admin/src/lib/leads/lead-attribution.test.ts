import { describe, expect, it } from 'vitest';
import { attributionFromClick, namedCode, partnerLabel, publicCode } from './lead-attribution';

describe('lead click attribution', () => {
  it('keeps a 9-digit public code and rejects anything else', () => {
    expect(publicCode('123456789')).toBe('123456789');
    expect(publicCode(' 123456789 ')).toBe('123456789');
    expect(publicCode('012345678')).toBeNull();
    expect(publicCode('12345678')).toBeNull();
    expect(publicCode(null)).toBeNull();
  });

  it('uses the company name, then the legal name', () => {
    expect(partnerLabel('Northwind', 'Northwind Legal BV')).toBe('Northwind');
    expect(partnerLabel('  ', 'Northwind Legal BV')).toBe('Northwind Legal BV');
    expect(partnerLabel(null, null)).toBe('');
  });

  it('builds name, uuid and code from the click, or nothing when the id is absent', () => {
    const campaigns = new Map([['camp-1', { name: 'Solar NL', shortCode: '123456789' }]]);
    const partners = new Map([['aff-1', { name: 'Northwind', shortCode: '987654321' }]]);
    const resolved = attributionFromClick(
      {
        campaign_id: 'camp-1',
        affiliate_id: 'aff-1',
        rotator_id: 'rot-missing',
        destination_id: null,
      },
      {
        campaigns,
        partners,
        rotators: new Map(),
        destinations: new Map(),
      },
    );
    expect(resolved.campaign).toEqual({ name: 'Solar NL', id: 'camp-1', shortCode: '123456789' });
    expect(resolved.partner).toEqual({ name: 'Northwind', id: 'aff-1', shortCode: '987654321' });
    expect(resolved.rotator).toEqual({ name: '-', id: 'rot-missing', shortCode: null });
    expect(resolved.destination).toBeNull();
    expect(namedCode(null, campaigns)).toBeNull();
  });
});
