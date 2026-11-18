import { describe, expect, it } from 'vitest';
import { mapLeadRow } from './supabase-integration-store';
import { hasServiceRoleConfigured } from '@/lib/supabase/env';

describe('SupabaseIntegrationStore helpers', () => {
  it('keeps unit tests on memory stores by default', () => {
    expect(hasServiceRoleConfigured()).toBe(false);
  });

  it('maps numeric payout and jsonb tracking from PostgREST rows', () => {
    const lead = mapLeadRow({
      id: '11111111-1111-4111-8111-111111111111',
      integration_id: '22222222-2222-4222-8222-222222222222',
      external_lead_id: 'LEAD-1',
      campaign_external_id: null,
      affiliate_external_id: null,
      campaign_id: null,
      affiliate_id: null,
      status: 'accepted',
      region: 'CA',
      country: 'US',
      payout: '12.50',
      currency: 'USD',
      filter_reason: null,
      tracking: { click_id: 'clk_1', rotator_id: null },
      fields: { email: 'a@example.com' },
      metadata: {},
      source_occurred_at: '2026-11-18T00:00:00.000Z',
      accepted_at: '2026-11-18T00:00:00.000Z',
      sold_at: null,
      last_event_id: 'evt_1',
      last_event_occurred_at: '2026-11-18T00:00:00.000Z',
      created_at: '2026-11-18T00:00:00.000Z',
      updated_at: '2026-11-18T00:00:00.000Z',
    });
    expect(lead.payout).toBe(12.5);
    expect(lead.tracking.click_id).toBe('clk_1');
    expect(lead.fields.email).toBe('a@example.com');
  });
});
