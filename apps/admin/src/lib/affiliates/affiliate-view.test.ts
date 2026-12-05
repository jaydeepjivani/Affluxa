import { describe, expect, it } from 'vitest';
import { resetAuditMemoryForTests, seedAuditLogForTests } from '@/lib/audit/audit-service';
import { describeAuditMetadata, formatAffiliateDate, loadResourceActivity } from './affiliate-view';

describe('affiliate view helpers', () => {
  it('formats dates in the platform timezone and survives bad input', () => {
    expect(formatAffiliateDate('2026-11-18T23:30:00.000Z', 'Europe/Amsterdam')).toBe('19 Nov 2026');
    expect(formatAffiliateDate('2026-11-18T23:30:00.000Z', 'Not/AZone')).toBe('18 Nov 2026');
    expect(formatAffiliateDate('nope', 'UTC')).toBe('—');
  });

  it('summarises audit metadata', () => {
    expect(describeAuditMetadata({ status: 'suspended', keys: ['name', 'status'], empty: '' })).toBe(
      'Status: — → suspended · Name: — → updated',
    );
    expect(describeAuditMetadata({})).toBe('—');
  });

  it('loads every matching audit row for the activity table', async () => {
    resetAuditMemoryForTests();
    for (let index = 0; index < 8; index += 1) {
      seedAuditLogForTests({
        id: `log-${index}`,
        action: 'campaign.update',
        resource_type: 'campaign',
        resource_id: 'cmp-1',
        metadata: { keys: ['name'] },
        created_at: `2026-11-0${index + 1}T04:30:00.000Z`,
      });
    }
    const rows = await loadResourceActivity('campaign', 'cmp-1', 'Asia/Calcutta');
    expect(rows).toHaveLength(8);
    expect(rows[0]).toMatchObject({
      action: 'campaign.update',
      detail: 'Name: — → updated',
      actorLabel: 'System',
      resourceType: 'campaign',
      resourceId: 'cmp-1',
    });
    expect(rows[0]?.when).toContain('2026');
    expect(rows[0]?.metadata).toContain('keys');
  });
});
