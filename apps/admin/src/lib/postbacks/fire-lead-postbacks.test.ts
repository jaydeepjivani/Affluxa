import { describe, expect, it } from 'vitest';
import { resetLeadRuntimeStoresForTests } from '@/lib/leads/lead-runtime-store';
import { createPostbackConfig, listPostbackLogs } from './postback-service';
import { fireLeadPostbacks, postbackFireInputFromPayload, type ClickPostbackSource } from './fire-lead-postbacks';

const AFFILIATE = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const CAMPAIGN = '33333333-3333-4333-8333-333333333333';
const ACTOR = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

const payload = {
  event_id: 'ci4:4ed9-66aa-a1d9-4168:sold',
  event_type: 'lead.accepted',
  occurred_at: '2026-12-07T05:47:16.000Z',
  lead: {
    external_lead_id: '4ed9-66aa-a1d9-4168',
    campaign_id: '1410',
    affiliate_id: '1006',
    status: 'sold',
    payout: 0,
    currency: 'USD',
    tracking: {
      click_id: 'clk_e2f08faf83f7c3d2a054d790',
      subid1: 'ae6f5376-f324-4994-a54d-bf6a3af5583d',
      subid2: '1001',
      subid3: '550',
    },
  },
};

const click: ClickPostbackSource = {
  affiliate_id: AFFILIATE,
  campaign_id: CAMPAIGN,
};

describe('fire lead postbacks from the click affiliate', () => {
  it('reads the nested lead payload and ignores the CRM affiliate id', () => {
    const input = postbackFireInputFromPayload(payload);
    expect(input).toMatchObject({
      event_type: 'lead.accepted',
      event_id: payload.event_id,
      external_lead_id: '4ed9-66aa-a1d9-4168',
      status: 'sold',
      click_id: 'clk_e2f08faf83f7c3d2a054d790',
      payout: 0,
      currency: 'USD',
    });
  });

  it('keeps a decimal payout that CI4 sent as a string', () => {
    const input = postbackFireInputFromPayload({
      ...payload,
      lead: { ...payload.lead, payout: '0.36' },
    });
    expect(input?.payout).toBe(0.36);
  });

  it('fires the click affiliate postback when event and status match', async () => {
    resetLeadRuntimeStoresForTests();
    const created = await createPostbackConfig(
      {
        affiliate_id: AFFILIATE,
        name: 'Accepted when sold',
        status: 'active',
        url_template: 'https://hooks.example.com/pb?click={click_id}&status={status}&aff={affiliate_id}&s1={sub1}&payout={payout}',
        fire_on: ['lead.accepted'],
        fire_on_status: ['sold'],
        http_method: 'GET',
        secret_header_name: null,
        secret_value: null,
      },
      ACTOR,
    );
    expect(created.ok).toBe(true);

    const fetchImpl = async (url: string | URL | Request) => {
      expect(String(url)).toContain('click=clk_e2f08faf83f7c3d2a054d790');
      expect(String(url)).toContain(`aff=${encodeURIComponent(AFFILIATE)}`);
      expect(String(url)).not.toContain('aff=1006');
      expect(String(url)).toContain('status=sold');
      expect(String(url)).toContain('s1=ae6f5376-f324-4994-a54d-bf6a3af5583d');
      return new Response('ok', { status: 200 });
    };

    const input = postbackFireInputFromPayload(payload);
    expect(input).not.toBeNull();
    const fired = await fireLeadPostbacks(input!, {
      lookupClick: async () => click,
      dispatch: (dispatchInput) =>
        import('./postback-service').then(({ dispatchPostback }) => dispatchPostback({ ...dispatchInput, fetchImpl })),
    });
    expect(fired.results).toHaveLength(1);
    expect(fired.results[0]?.outcome).toBe('success');
    expect(fired.results[0]?.external_lead_id).toBe('4ed9-66aa-a1d9-4168');

    const logs = await listPostbackLogs({ external_lead_id: '4ed9-66aa-a1d9-4168' });
    expect(logs.ok && logs.value).toHaveLength(1);
  });

  it('does not fire another affiliate and skips a status that is not selected', async () => {
    resetLeadRuntimeStoresForTests();
    await createPostbackConfig(
      {
        affiliate_id: OTHER,
        name: 'Other affiliate',
        status: 'active',
        url_template: 'https://hooks.example.com/other?click={click_id}',
        fire_on: ['lead.accepted'],
        fire_on_status: ['sold'],
        http_method: 'GET',
        secret_header_name: null,
        secret_value: null,
      },
      ACTOR,
    );
    await createPostbackConfig(
      {
        affiliate_id: AFFILIATE,
        name: 'Accepted only',
        status: 'active',
        url_template: 'https://hooks.example.com/accepted?click={click_id}',
        fire_on: ['lead.accepted'],
        fire_on_status: ['accepted'],
        http_method: 'GET',
        secret_header_name: null,
        secret_value: null,
      },
      ACTOR,
    );

    let calls = 0;
    const input = postbackFireInputFromPayload(payload)!;
    const fired = await fireLeadPostbacks(input, {
      lookupClick: async () => click,
      dispatch: async (dispatchInput) => {
        calls += 1;
        const { dispatchPostback } = await import('./postback-service');
        return dispatchPostback({
          ...dispatchInput,
          fetchImpl: async () => {
            throw new Error('should not send');
          },
        });
      },
    });
    expect(calls).toBe(1);
    expect(fired.results[0]?.outcome).toBe('skipped');
    expect(fired.results[0]?.error_message).toBe('status_not_configured');
    expect(fired.results[0]?.affiliate_id).toBe(AFFILIATE);
  });

  it('does nothing when the click is unknown', async () => {
    const input = postbackFireInputFromPayload(payload)!;
    const fired = await fireLeadPostbacks(input, { lookupClick: async () => null });
    expect(fired).toEqual({ results: [], reason: 'click_not_found' });
  });
});
