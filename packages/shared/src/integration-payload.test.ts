import { describe, expect, it } from 'vitest';
import {
  validateLeadLifecycleEventPayload,
  validateLeadPatchPayload,
  validateLeadSyncPayload,
} from './integration-payload';
import { validateIntegrationWrite } from './integrations';

describe('integration payloads and registry validation', () => {
  it('validates canonical lead sync payloads', () => {
    const result = validateLeadSyncPayload({
      event_id: 'evt_1',
      event_type: 'lead.created',
      occurred_at: '2026-11-17T10:30:00+05:30',
      lead: {
        external_lead_id: 'LEAD-1',
        status: 'created',
        fields: { custom_field: 'value' },
      },
    });
    expect(result.ok).toBe(true);
  });

  it('rejects invalid event types and patch external id overrides', () => {
    expect(
      validateLeadSyncPayload({
        event_id: 'e',
        event_type: 'lead.unknown',
        occurred_at: '2026-11-17T10:30:00Z',
        lead: { external_lead_id: 'L1', status: 'created' },
      }).ok,
    ).toBe(false);

    expect(
      validateLeadPatchPayload({
        event_id: 'e',
        occurred_at: '2026-11-17T10:30:00Z',
        lead: { external_lead_id: 'L1', status: 'accepted' },
      }).ok,
    ).toBe(false);
  });

  it('validates lifecycle events and integration writes', () => {
    expect(
      validateLeadLifecycleEventPayload({
        event_id: 'e2',
        event_type: 'lead.accepted',
        occurred_at: '2026-11-17T10:30:00Z',
        external_lead_id: 'L2',
      }).ok,
    ).toBe(true);

    const integration = validateIntegrationWrite({
      name: 'CI4',
      slug: 'ci4-main',
      status: 'active',
      rate_limit_per_minute: 60,
      ip_allowlist: ['203.0.113.10'],
    });
    expect(integration.ok).toBe(true);
  });
});
