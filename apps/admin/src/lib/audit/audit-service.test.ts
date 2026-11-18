import { beforeEach, describe, expect, it } from 'vitest';
import {
  getAuditGovernanceNotes,
  listAuditLogs,
  resetAuditMemoryForTests,
  seedAuditLogForTests,
} from './audit-service';

describe('M08.7 audit explorer service', () => {
  beforeEach(() => {
    resetAuditMemoryForTests();
  });

  it('redacts secrets and supports correlation/action filters', async () => {
    seedAuditLogForTests({
      action: 'settings.update',
      resource_type: 'system_settings',
      resource_id: 's1',
      metadata: {
        correlation_id: 'corr-1',
        api_key: 'super-secret',
        before: { timezone: 'UTC' },
        after: { timezone: 'Asia/Calcutta' },
      },
    });

    const result = await listAuditLogs({
      correlation_id: 'corr-1',
      action: 'settings',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.total).toBe(1);
    expect(result.value.items[0]?.metadata.api_key).toBe('[REDACTED]');
    expect(result.value.items[0]?.correlation_id).toBe('corr-1');
    expect(result.value.items[0]?.after_summary).toContain('Asia/Calcutta');
  });

  it('exposes retention and tamper-resistance notes', () => {
    const notes = getAuditGovernanceNotes();
    expect(notes.retention_days).toBe(365);
    expect(notes.tamper_resistance.toLowerCase()).toContain('append');
  });
});
