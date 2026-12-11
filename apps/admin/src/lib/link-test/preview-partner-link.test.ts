import { describe, expect, it } from 'vitest';
import { RotatorMemoryStore, type PostbackConfig, type PostbackLog } from '@affluxa/shared';
import { fireCapturedPostback } from './fire-partner-postback';
import { previewPartnerLink } from './preview-partner-link';

const HOSTS = ['go.affluxa.test'];
const AFF = '11111111-1111-4111-8111-111111111111';
const CMP = '22222222-2222-4222-8222-222222222222';
const PAGE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function config(template: string, id = '33333333-3333-4333-8333-333333333333'): PostbackConfig {
  return {
    id,
    affiliate_id: AFF,
    campaign_id: null,
    name: 'HasOffers sale',
    status: 'active',
    url_template: template,
    fire_on: ['lead.sold'],
    fire_on_status: ['sold'],
    http_method: 'GET',
    secret_header_name: null,
    has_secret: false,
    created_at: '2026-12-10T00:00:00.000Z',
    updated_at: '2026-12-10T00:00:00.000Z',
  };
}

describe('preview a partner link without counting an Affluxa click', () => {
  it('renders the buyer URL from their click id and does not move weights', async () => {
    const store = new RotatorMemoryStore();
    const created = store.createRotator({
      name: 'Roofing',
      slug: 'roof',
      status: 'active',
      timezone: 'UTC',
      campaign_ids: [CMP],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const dest = store.addDestination({
      rotator_id: created.value.id,
      landing_page_id: PAGE,
      label: 'Roofing primary',
      weight: 5,
      daily_cap: 100,
      destination_url: 'https://offers.example/roofing',
    });
    expect(dest.ok).toBe(true);
    if (!dest.ok) return;
    store.setDestinationParams(dest.value.id, [
      { param_key: 'cid', macro_template: '{click_id}' },
      { param_key: 's1', macro_template: '{subid}' },
    ]);
    const weight = dest.value.current_weight;
    const landed = `https://go.affluxa.test/r/roof?affiliate_id=${AFF}&campaign_id=${CMP}&sub1=nw_clk_99102&source=meta`;
    const preview = await previewPartnerLink('https://track.partner.example/click?offer=8841', {
      hosts: HOSTS,
      store,
      fetchImpl: (() => Promise.resolve(new Response(null, { status: 302, headers: { location: landed } }))) as typeof fetch,
      listPostbacks: async () => [config('https://track.partner.example/pb?click_id={sub1}&payout={payout}')],
      namesFor: async () => ({ affiliate: 'Northwind Media', campaign: 'Roofing' }),
    });
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    expect(preview.value.affiliateName).toBe('Northwind Media');
    expect(preview.value.destinationLabel).toBe('Roofing primary');
    expect(preview.value.redirectUrl).toContain('s1=nw_clk_99102');
    expect(preview.value.redirectUrl).toContain(`cid=${preview.value.affluxaClickId}`);
    expect(preview.value.fills.find((row) => row.macro === '{sub1}')?.value).toBe('nw_clk_99102');
    expect(preview.value.postbacks[0]?.warnings).toEqual([]);
    expect(store.clicks).toHaveLength(0);
    expect(store.destinations.get(dest.value.id)?.current_weight).toBe(weight);

    const captured = await previewPartnerLink(landed, {
      hosts: HOSTS,
      store,
      fromPartnerBrowser: true,
      listPostbacks: async () => [],
      namesFor: async () => ({ affiliate: 'Northwind Media', campaign: 'Roofing' }),
    });
    expect(captured.ok).toBe(true);
    if (!captured.ok) return;
    expect(captured.value.direct).toBe(false);
    expect(captured.value.warnings.join(' ')).not.toContain('assignment link');
    expect(captured.value.hops[0]?.note).toContain('recorded the click');
    expect(store.clicks).toHaveLength(0);
  });
});

describe('fire the captured postback', () => {
  it('sends their click id and refuses a postback from another partner', async () => {
    let sent = '';
    const fired = await fireCapturedPostback(
      {
        postback_config_id: '33333333-3333-4333-8333-333333333333',
        affiliate_id: AFF,
        campaign_id: CMP,
        affluxa_click_id: 'clk_preview',
        subid: 'nw_clk_99102',
        subid1: null,
        subid2: null,
        subid3: null,
        event_type: 'lead.sold',
        status: 'sold',
        payout: 1,
        currency: 'USD',
      },
      {
        list: async () => [{ id: '33333333-3333-4333-8333-333333333333' }],
        dispatch: async (input) => {
          sent = String(input.context.sub1);
          const log: PostbackLog = {
            id: 'log-1',
            postback_config_id: input.postback_config_id,
            affiliate_id: AFF,
            event_id: input.event_id,
            event_type: input.event_type,
            external_lead_id: input.external_lead_id ?? null,
            attempt: 1,
            idempotency_key: 'idem',
            request_url_redacted: 'https://track.partner.example/pb?click_id=nw_clk_99102',
            request_method: 'GET',
            response_status: 200,
            response_body_redacted: 'ok',
            latency_ms: 40,
            outcome: 'success',
            error_message: null,
            created_at: '2026-12-10T00:00:00.000Z',
          };
          return { ok: true, value: log };
        },
      },
    );
    expect(sent).toBe('nw_clk_99102');
    expect(fired.ok).toBe(true);
    if (!fired.ok) return;
    expect(fired.event_id.startsWith('test_')).toBe(true);
    expect(fired.outcome).toBe('success');

    const refused = await fireCapturedPostback(
      {
        postback_config_id: '99999999-9999-4999-8999-999999999999',
        affiliate_id: AFF,
        campaign_id: CMP,
        affluxa_click_id: 'clk_preview',
        subid: 'nw_clk_99102',
        subid1: null,
        subid2: null,
        subid3: null,
        event_type: 'lead.sold',
        status: 'sold',
        payout: 1,
        currency: 'USD',
      },
      { list: async () => [{ id: '33333333-3333-4333-8333-333333333333' }], dispatch: async () => {
        throw new Error('should not dispatch');
      } },
    );
    expect(refused.ok).toBe(false);
  });
});
