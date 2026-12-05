import { describe, expect, it } from 'vitest';
import { auditChangeMetadata, readAuditFieldChanges, summarizeAuditMetadata } from './audit-change';

describe('audit change metadata', () => {
  it('records only the fields that changed, and masks secrets', () => {
    const metadata = auditChangeMetadata(
      { name: 'Spring', status: 'draft', payout_amount: 10, api_key: 'old-secret', updated_at: 't1' },
      { name: 'Spring', status: 'active', payout_amount: 12, api_key: 'new-secret', updated_at: 't2' },
    );
    expect(metadata.changes).toEqual([
      { field: 'status', from: 'draft', to: 'active' },
      { field: 'payout_amount', from: '10', to: '12' },
      { field: 'api_key', from: '[REDACTED]', to: '[REDACTED]' },
    ]);
    expect(summarizeAuditMetadata(metadata)).toBe('Status: draft → active · Payout Amount: 10 → 12 · Api Key: [REDACTED] → [REDACTED]');
  });

  it('describes a create as empty to the new values', () => {
    const metadata = auditChangeMetadata(null, { name: 'Adaff', status: 'active' }, { campaign_id: 'cmp-1' });
    expect(summarizeAuditMetadata(metadata)).toContain('Name: — → Adaff');
    expect(summarizeAuditMetadata(metadata)).toContain('Status: — → active');
    expect(metadata.campaign_id).toBe('cmp-1');
  });

  it('reads older flat metadata that only stored from/to or a key list', () => {
    expect(readAuditFieldChanges({ from: 'active', to: 'suspended' })).toEqual([
      { field: 'status', from: 'active', to: 'suspended' },
    ]);
    expect(summarizeAuditMetadata({ status: 'suspended', keys: ['name', 'status'], empty: '' })).toBe(
      'Status: — → suspended · Name: — → updated',
    );
    expect(summarizeAuditMetadata({})).toBe('—');
  });
});
