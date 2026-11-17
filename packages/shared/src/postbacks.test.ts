import { describe, expect, it } from 'vitest';
import {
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
      validatePostbackUrlTemplate(
        'https://tracker.example/pb?click={click_id}&payout={payout}',
      ).ok,
    ).toBe(true);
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
