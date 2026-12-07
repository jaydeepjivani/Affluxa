import { describe, expect, it } from 'vitest';
import { resetLeadRuntimeStoresForTests } from '@/lib/leads/lead-runtime-store';
import {
  createPostbackConfig,
  dispatchPostback,
  listPostbackConfigs,
  listPostbackLogs,
} from './postback-service';

const AFFILIATE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ACTOR = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

describe('M03.6/M03.7 postback service', () => {
  it('creates configs without returning secrets and dispatches idempotently', async () => {
    resetLeadRuntimeStoresForTests();
    const created = await createPostbackConfig(
      {
        affiliate_id: AFFILIATE,
        name: 'Sold PB',
        status: 'active',
        url_template: 'https://hooks.example.com/pb?click={click_id}&event={event_id}',
        fire_on: ['lead.sold'],
        http_method: 'GET',
        secret_header_name: 'X-Token',
        secret_value: 'super-secret',
      },
      ACTOR,
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.has_secret).toBe(true);
    expect(
      Object.prototype.hasOwnProperty.call(created.value, 'secret_value'),
    ).toBe(false);

    const listed = await listPostbackConfigs({ affiliate_id: AFFILIATE });
    expect(listed.ok && listed.value[0]?.has_secret).toBe(true);

    const fetchImpl: typeof fetch = async () =>
      new Response('ok', { status: 200 });

    const first = await dispatchPostback({
      postback_config_id: created.value.id,
      event_type: 'lead.sold',
      event_id: 'evt_sold_1',
      external_lead_id: 'LEAD-1',
      context: { click_id: 'clk_1', event_id: 'evt_sold_1' },
      fetchImpl,
    });
    expect(first.ok && first.value.outcome).toBe('success');

    // Same attempt key is idempotent: returns the original success log.
    const replay = await dispatchPostback({
      postback_config_id: created.value.id,
      event_type: 'lead.sold',
      event_id: 'evt_sold_1',
      context: { click_id: 'clk_1', event_id: 'evt_sold_1' },
      fetchImpl,
    });
    expect(replay.ok && replay.value.outcome).toBe('success');
    if (first.ok && replay.ok) {
      expect(replay.value.id).toBe(first.value.id);
    }

    // A later attempt after success is marked duplicate and does not re-fire.
    const later = await dispatchPostback({
      postback_config_id: created.value.id,
      event_type: 'lead.sold',
      event_id: 'evt_sold_1',
      attempt: 2,
      context: { click_id: 'clk_1', event_id: 'evt_sold_1' },
      fetchImpl,
    });
    expect(later.ok && later.value.outcome).toBe('duplicate');

    const logs = await listPostbackLogs({ q: 'evt_sold_1' });
    expect(logs.ok && logs.value.length).toBeGreaterThanOrEqual(2);

    const forConfig = await listPostbackLogs({ postback_config_id: created.value.id });
    expect(forConfig.ok && forConfig.value.every((log) => log.postback_config_id === created.value.id)).toBe(true);
    expect(forConfig.ok && forConfig.value.length).toBeGreaterThanOrEqual(2);
    const other = await listPostbackLogs({ postback_config_id: '99999999-9999-4999-8999-999999999999' });
    expect(other.ok && other.value.length).toBe(0);
    expect((await listPostbackLogs({ postback_config_id: 'nope' })).ok).toBe(false);

    const forLead = await listPostbackLogs({ external_lead_id: 'LEAD-1' });
    expect(forLead.ok && forLead.value.every((row) => row.external_lead_id === 'LEAD-1')).toBe(true);
    expect(forLead.ok && forLead.value.length).toBe(1);
  });

  it('skips dispatch when the lead status is not selected', async () => {
    resetLeadRuntimeStoresForTests();
    const created = await createPostbackConfig(
      {
        affiliate_id: AFFILIATE,
        name: 'Sold only',
        status: 'active',
        url_template: 'https://hooks.example.com/pb?status={status}',
        fire_on: ['lead.status_changed'],
        fire_on_status: ['sold'],
        http_method: 'GET',
        secret_header_name: null,
        secret_value: null,
      },
      ACTOR,
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.fire_on_status).toEqual(['sold']);

    const fetchImpl: typeof fetch = async () => new Response('ok', { status: 200 });
    const skipped = await dispatchPostback({
      postback_config_id: created.value.id,
      event_type: 'lead.status_changed',
      event_id: 'evt_rejected',
      external_lead_id: 'LEAD-9',
      context: { status: 'rejected', event_id: 'evt_rejected' },
      fetchImpl,
    });
    expect(skipped.ok && skipped.value.outcome).toBe('skipped');
    expect(skipped.ok && skipped.value.lead_status).toBe('rejected');
    expect(skipped.ok && skipped.value.error_message).toBe('status_not_configured');

    const fired = await dispatchPostback({
      postback_config_id: created.value.id,
      event_type: 'lead.status_changed',
      event_id: 'evt_sold',
      external_lead_id: 'LEAD-9',
      context: { status: 'sold', event_id: 'evt_sold' },
      fetchImpl,
    });
    expect(fired.ok && fired.value.outcome).toBe('success');
    expect(fired.ok && fired.value.request_url_redacted).toContain('status=sold');
  });
});
