import { describe, expect, it } from 'vitest';
import {
  AUDIT_RETENTION_DAYS,
  AUDIT_TAMPER_RESISTANCE,
  auditMetadataIsRedacted,
  redactAuditMetadata,
  toAuditExplorerRecord,
} from './audit-redaction';

describe('M08.7 audit redaction', () => {
  it('redacts sensitive metadata keys and extracts correlation/before/after', () => {
    const record = toAuditExplorerRecord({
      id: 'a1',
      actor_id: 'u1',
      action: 'settings.update',
      resource_type: 'system_settings',
      resource_id: 's1',
      metadata: {
        correlation_id: 'corr-99',
        before: { token: 'super-secret', timezone: 'UTC' },
        after: { timezone: 'Asia/Calcutta' },
        api_key: 'should-hide',
        note: 'ok',
      },
      created_at: '2026-11-17T12:00:00.000Z',
    });
    expect(record.correlation_id).toBe('corr-99');
    expect(record.metadata.api_key).toBe('[REDACTED]');
    expect(record.before_summary).toContain('[REDACTED]');
    expect(record.after_summary).toContain('Asia/Calcutta');
    expect(auditMetadataIsRedacted(record.metadata)).toBe(true);
  });

  it('documents retention and tamper resistance', () => {
    expect(AUDIT_RETENTION_DAYS).toBe(365);
    expect(AUDIT_TAMPER_RESISTANCE.toLowerCase()).toContain('append');
    const raw = redactAuditMetadata({ password: 'x', safe: 1 });
    expect(raw.password).toBe('[REDACTED]');
    expect(raw.safe).toBe(1);
  });
});
