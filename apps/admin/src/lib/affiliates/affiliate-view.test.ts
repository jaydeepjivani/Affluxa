import { describe, expect, it } from 'vitest';
import { describeAuditMetadata, formatAffiliateDate } from './affiliate-view';

describe('affiliate view helpers', () => {
  it('formats dates in the platform timezone and survives bad input', () => {
    expect(formatAffiliateDate('2026-11-18T23:30:00.000Z', 'Europe/Amsterdam')).toBe('19 Nov 2026');
    expect(formatAffiliateDate('2026-11-18T23:30:00.000Z', 'Not/AZone')).toBe('18 Nov 2026');
    expect(formatAffiliateDate('nope', 'UTC')).toBe('—');
  });

  it('summarises audit metadata', () => {
    expect(describeAuditMetadata({ status: 'suspended', keys: ['name', 'status'], empty: '' })).toBe(
      'status: suspended · keys: name, status',
    );
    expect(describeAuditMetadata({})).toBe('—');
  });
});
