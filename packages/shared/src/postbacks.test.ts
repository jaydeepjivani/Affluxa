import { describe, expect, it } from 'vitest';
import {
  assertSafePostbackRequestUrl,
  planPostbackDispatch,
  redactPostbackUrl,
  renderPostbackUrl,
  validatePostbackConfigWrite,
  validatePostbackUrlTemplate,
} from './postbacks';

const AFFILIATE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

describe('M03.6/M03.7 postback config and dispatch', () => {
  it('rejects SSRF templates and allows partner token query params', () => {
    expect(
      validatePostbackUrlTemplate('https://127.0.0.1/pb?click={click_id}').ok,
    ).toBe(false);
    expect(
      validatePostbackUrlTemplate('http://tracker.example/pb?click={click_id}').ok,
    ).toBe(true);
    expect(
      validatePostbackUrlTemplate('http://127.0.0.1/pb').ok,
    ).toBe(false);
    expect(
      validatePostbackUrlTemplate('ftp://tracker.example/pb').ok,
    ).toBe(false);
    expect(
      validatePostbackUrlTemplate('https://{click_id}.example/pb').ok,
    ).toBe(false);
    expect(
      validatePostbackUrlTemplate(
        'https://tracker.example/pb?api_key=abc&click={click_id}',
      ).ok,
    ).toBe(true);
    const partner = validatePostbackUrlTemplate(
      'https://lma.clicks9.com/npb/?token=1322b2c641394ffe8269c64e9609c0ed&m=3229&clickid=%7Bsub1%7D&price=%7Bpayout%7D',
    );
    expect(partner.ok).toBe(true);
    if (partner.ok) {
      expect(partner.value).toContain('token=1322b2c641394ffe8269c64e9609c0ed');
      expect(partner.value).toContain('clickid={sub1}');
      expect(partner.value).toContain('price={payout}');
    }
    expect(
      validatePostbackUrlTemplate(
        'https://tracker.example/pb?click={click_id}&payout={payout}',
      ).ok,
    ).toBe(true);
  });

  it('blocks unsafe rendered request URLs at dispatch planning', () => {
    const plan = planPostbackDispatch({
      config: {
        id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        status: 'active',
        url_template: 'https://tracker.example/pb?host={sub1}',
        fire_on: ['lead.sold'],
        http_method: 'GET',
      },
      event_type: 'lead.sold',
      event_id: 'evt_ssrf',
      attempt: 1,
      // Macro cannot rewrite hostname after template hardening; path/query still validated.
      context: { sub1: 'ok', event_id: 'evt_ssrf' },
      already_succeeded: false,
    });
    expect(plan.should_fire).toBe(true);

    const blocked = planPostbackDispatch({
      config: {
        id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        status: 'active',
        // Crafted via direct plan (simulating a compromised/legacy template).
        url_template: 'https://127.0.0.1/pb',
        fire_on: ['lead.sold'],
        http_method: 'GET',
      },
      event_type: 'lead.sold',
      event_id: 'evt_ssrf2',
      attempt: 1,
      context: { event_id: 'evt_ssrf2' },
      already_succeeded: false,
    });
    expect(blocked.should_fire).toBe(false);
    expect(blocked.reason).toMatch(/unsafe_url/);
    expect(assertSafePostbackRequestUrl('https://169.254.169.254/latest').ok).toBe(
      false,
    );
  });

  it('validates writes and redacts secrets in URLs', () => {
    const parsed = validatePostbackConfigWrite({
      affiliate_id: AFFILIATE,
      name: 'Sold postback',
      status: 'active',
      url_template: 'https://tracker.example/pb?click={click_id}',
      fire_on: ['lead.sold'],
      http_method: 'GET',
      secret_header_name: 'X-Token',
      secret_value: 'super-secret',
    });
    expect(parsed.ok).toBe(true);

    const rendered = renderPostbackUrl(
      'https://tracker.example/pb?click={click_id}&token=keep',
      { click_id: 'clk_1' },
    );
    expect(rendered).toContain('click=clk_1');
    expect(redactPostbackUrl(rendered)).toContain('token=%5BREDACTED%5D');
  });

  it('plans idempotent dispatch without duplicate firing', () => {
    const config = {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      status: 'active' as const,
      url_template: 'https://tracker.example/pb?e={event_id}',
      fire_on: ['lead.sold' as const],
      http_method: 'GET' as const,
    };
    const first = planPostbackDispatch({
      config,
      event_type: 'lead.sold',
      event_id: 'evt_9',
      attempt: 1,
      context: { event_id: 'evt_9' },
      already_succeeded: false,
    });
    expect(first.should_fire).toBe(true);

    const dup = planPostbackDispatch({
      config,
      event_type: 'lead.sold',
      event_id: 'evt_9',
      attempt: 1,
      context: { event_id: 'evt_9' },
      already_succeeded: true,
    });
    expect(dup.should_fire).toBe(false);
    expect(dup.reason).toBe('duplicate');
  });

  it('fires on a configured lead status and skips the others', () => {
    const config = {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      status: 'active' as const,
      url_template: 'https://tracker.example/pb?status={status}',
      fire_on: ['lead.status_changed' as const],
      fire_on_status: ['sold' as const],
      http_method: 'GET' as const,
    };
    const sold = planPostbackDispatch({
      config,
      event_type: 'lead.status_changed',
      event_id: 'evt_status',
      attempt: 1,
      context: { status: 'sold', event_id: 'evt_status' },
      already_succeeded: false,
    });
    expect(sold.should_fire).toBe(true);
    expect(sold.request_url).toContain('status=sold');

    const rejected = planPostbackDispatch({
      config,
      event_type: 'lead.status_changed',
      event_id: 'evt_status_2',
      attempt: 1,
      context: { status: 'rejected' },
      already_succeeded: false,
    });
    expect(rejected.should_fire).toBe(false);
    expect(rejected.reason).toBe('status_not_configured');

    const anyStatus = planPostbackDispatch({
      config: { ...config, fire_on_status: [] },
      event_type: 'lead.status_changed',
      event_id: 'evt_status_3',
      attempt: 1,
      context: { status: 'rejected' },
      already_succeeded: false,
    });
    expect(anyStatus.should_fire).toBe(true);
  });

  it('rejects an unknown lead status', () => {
    const parsed = validatePostbackConfigWrite({
      affiliate_id: AFFILIATE,
      name: 'Status postback',
      status: 'active',
      url_template: 'https://tracker.example/pb?click={click_id}',
      fire_on: ['lead.status_changed'],
      fire_on_status: 'sold,nope',
      http_method: 'GET',
    });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toMatch(/nope/);
  });
});
