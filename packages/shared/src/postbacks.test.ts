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
  it('rejects SSRF and secret-like query templates', () => {
    expect(
      validatePostbackUrlTemplate('https://127.0.0.1/pb?click={click_id}').ok,
    ).toBe(false);
    expect(
      validatePostbackUrlTemplate('http://evil.example/pb').ok,
    ).toBe(false);
    expect(
      validatePostbackUrlTemplate(
        'https://tracker.example/pb?api_key=abc&click={click_id}',
      ).ok,
    ).toBe(false);
    expect(
      validatePostbackUrlTemplate('https://{click_id}.example/pb').ok,
    ).toBe(false);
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
});
