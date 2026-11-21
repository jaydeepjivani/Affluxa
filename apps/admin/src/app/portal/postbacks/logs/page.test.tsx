import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PortalPostbackLogsScreen, type PortalPostbackLogsParams } from './page';
import { SECRET, config, log, logs, paused, shell } from '../test-fixtures';

function render(params: PortalPostbackLogsParams = {}, over: Partial<Parameters<typeof PortalPostbackLogsScreen>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(PortalPostbackLogsScreen, {
      shell: { ...shell, greeting: 'Postbacks / Delivery logs' },
      params,
      timezone: 'Europe/Amsterdam',
      configs: { ok: true, value: [config, paused] },
      logs: { ok: true, value: logs },
      ...over,
    }),
  );
}

const count = (html: string, label: string) => html.match(new RegExp(`${label}<span[^>]*>(\\d+)</span>`))?.[1];

describe('PortalPostbackLogsScreen', () => {
  it('renders the logs table with outcome tabs, counts and the redaction note', () => {
    const html = render();
    expect(html).toContain('Delivery logs');
    expect(html).toContain('Postbacks / Delivery logs');
    expect(html).toContain('← Back to postbacks');
    for (const col of ['Result', 'Event', 'Endpoint', 'Attempt', 'HTTP', 'Time', 'Request (redacted)', 'When']) {
      expect(html).toContain(`>${col}</th>`);
    }
    expect(count(html, 'All')).toBe('3');
    expect(count(html, 'Delivered')).toBe('1');
    expect(count(html, 'Failed')).toBe('1');
    expect(count(html, 'Not sent')).toBe('1');
    expect(html).toContain('href="/portal/postbacks/logs?outcome=failed"');
    expect(html).toContain('https://track.example.com/pb?cid=ck_1&amp;payout=24.5');
    expect(html).toContain('5.0 s');
    expect(html).toContain('Staging · Accepted');
    expect(html).toContain('secret-like values show as [REDACTED]');
    expect(html).not.toContain('Clear filters');
  });

  it('never renders secrets, lead references or idempotency internals', () => {
    const html = render({ q: 'evt' });
    expect(html).not.toContain(SECRET);
    expect(html).not.toContain('CI4-L-884213');
    expect(html).not.toContain('idem-key-1');
  });

  it('filters by outcome, endpoint, event and search on the server, keeping filters in tab links', () => {
    expect(render({ outcome: 'failed' })).not.toContain('212 ms');
    const byConfig = render({ config: paused.id });
    expect(byConfig).not.toContain('5.0 s');
    expect(count(byConfig, 'All')).toBe('1');
    expect(byConfig).toContain(`href="/portal/postbacks/logs?config=${paused.id}&amp;outcome=success"`);
    expect(byConfig).toContain('Clear filters');
    expect(render({ event: 'lead.accepted' })).not.toContain('212 ms');
    const searched = render({ q: '503' });
    expect(count(searched, 'All')).toBe('1');
    expect(searched).toContain('5.0 s');
    // Lead references are not searchable.
    expect(render({ q: 'CI4-L' })).toContain('No attempts with this result');
    // Unknown filter values are ignored.
    expect(count(render({ outcome: 'bogus', event: 'nope' }), 'All')).toBe('3');
  });

  it('uses a GET form with endpoint, event, search and page size (default 25)', () => {
    const html = render({ outcome: 'failed', config: config.id });
    expect(html).toContain('method="get"');
    expect(html).toContain('action="/portal/postbacks/logs"');
    expect(html).toContain('name="outcome" value="failed"');
    expect(html).toMatch(/<option value="33333333-3333-4333-8333-333333333333" selected="">Voluum · Sold<\/option>/);
    expect(html).toContain('name="event"');
    expect(html).toContain('name="q"');
    expect(html).toMatch(/<option value="25" selected="">25 \/ page<\/option>/);
    for (const size of [10, 50, 100]) expect(html).toContain(`<option value="${size}">${size} / page</option>`);
  });

  it('paginates with the chosen page size', () => {
    const many = Array.from({ length: 30 }, (_, i) => log({ id: `l${i}`, latency_ms: 100 + i }));
    const first = render({}, { logs: { ok: true, value: many } });
    expect(first).toContain('124 ms');
    expect(first).not.toContain('125 ms');
    const second = render({ page: '2', pageSize: '10' }, { logs: { ok: true, value: many } });
    expect(second).toContain('110 ms');
    expect(second).not.toContain('109 ms');
    expect(second).toContain('pageSize=10');
  });

  it('shows empty, no-match and error states', () => {
    const empty = render({}, { logs: { ok: true, value: [] } });
    expect(empty).toContain('No deliveries yet');
    const none = render({ q: 'nothing-matches' });
    expect(none).toContain('No attempts with this result');
    expect(none).toContain('Show all attempts');
    const broken = render({ outcome: 'failed' }, { logs: { ok: false, error: 'db down' } });
    expect(broken).toContain('Delivery logs unavailable');
    expect(broken).toContain('Retry');
    expect(broken).toContain('href="/portal/postbacks/logs?outcome=failed"');
  });
});
