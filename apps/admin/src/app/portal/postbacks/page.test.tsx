import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PortalPostbacksScreen } from './page';
import { CAMP, SECRET, config, log, logs, paused, shell } from './test-fixtures';

function render(
  params: { saved?: string; error?: string } = {},
  over: Partial<Parameters<typeof PortalPostbacksScreen>[0]> = {},
) {
  return renderToStaticMarkup(
    createElement(PortalPostbacksScreen, {
      shell,
      params,
      timezone: 'Europe/Amsterdam',
      configs: { ok: true, value: [config, paused] },
      logs: { ok: true, value: logs },
      campaigns: [{ id: CAMP, name: 'Solar NL' }],
      ...over,
    }),
  );
}

describe('PortalPostbacksScreen', () => {
  it('renders the copy, privacy note, KPIs and endpoint cards', () => {
    const html = render();
    expect(html).toContain('Manage your own postback endpoints and review redacted delivery history.');
    expect(html).toContain('Your data only.');
    expect(html).toContain('Good morning, Sam');
    expect(html).toContain('Voluum · Sold');
    expect(html).toContain('Solar NL');
    expect(html).toContain('All my campaigns');
    expect(html).toContain('Paused');
    expect(html).toContain('🔒 X-NW-Signature');
    expect(html).toContain('Active endpoints');
    expect(html).toContain('1 / 2');
    expect(html).toContain('50%');
    expect(html).toContain('Setup help');
    expect(html).toContain('Unique event ID (dedupe on this)');
    expect(html).toContain('Fires on');
    expect(html).toContain('Payout changed');
    // Last sent attempt for the first endpoint is the newest one (success), plus its rate.
    expect(html).toContain('Last delivered');
    expect(html).toContain('50% delivered');
    expect(html).toContain('No deliveries yet');
  });

  it('links to the configure and logs screens, and pause / resume posts only id + status', () => {
    const html = render();
    expect(html).toContain('href="/portal/postbacks/new"');
    expect(html).toContain('href="/portal/postbacks/logs"');
    expect(html).toContain(`href="/portal/postbacks/${config.id}"`);
    expect(html).toContain(`href="/portal/postbacks/logs?config=${config.id}"`);
    expect(html).toContain('name="status" value="disabled"');
    expect(html).toContain('name="status" value="active"');
    expect(html).toContain('aria-label="Pause Voluum · Sold"');
    expect(html).toContain('aria-label="Resume Staging · Accepted"');
    // No configure form on the list screen.
    expect(html).not.toContain('name="url_template"');
  });

  it('shows the last failed attempt on an endpoint card', () => {
    const html = render({}, { logs: { ok: true, value: [logs[1], logs[0]] } });
    expect(html).toContain('Last attempt failed ·');
  });

  it('never renders secrets, lead references or idempotency internals', () => {
    const html = render();
    expect(html).not.toContain(SECRET);
    expect(html).not.toContain('CI4-L-884213');
    expect(html).not.toContain('idem-key-1');
    expect(html).not.toContain('name="affiliate_id"');
  });

  it('previews the newest delivery logs', () => {
    const html = render();
    expect(html).toContain('Recent delivery logs');
    expect(html).toContain('View all delivery logs →');
    expect(html).toContain('Delivered');
    expect(html).toContain('Not sent');
    expect(html).toContain('5.0 s');
    expect(html).toContain('503');
    const many = Array.from({ length: 8 }, (_, i) => log({ id: `l${i}`, latency_ms: 100 + i }));
    const capped = render({}, { logs: { ok: true, value: many } });
    expect(capped).toContain('104 ms');
    expect(capped).not.toContain('105 ms');
  });

  it('shows saved and error banners', () => {
    expect(render({ saved: 'disabled' })).toContain('Endpoint paused.');
    expect(render({ saved: 'enabled' })).toContain('Endpoint resumed.');
    expect(render({ saved: 'updated' })).toContain('Changes saved.');
    expect(render({ saved: 'created' })).toContain('Endpoint added.');
    const failed = render({ error: 'Postback not found.' });
    expect(failed).toContain('Couldn’t save.');
    expect(failed).toContain('Postback not found.');
    expect(render({ error: 'FORBIDDEN' })).toContain('You don’t have permission to do that.');
  });

  it('shows empty states', () => {
    const html = render({}, { configs: { ok: true, value: [] }, logs: { ok: true, value: [] } });
    expect(html).toContain('No postbacks yet');
    expect(html).toContain('No deliveries yet — once one of your leads is accepted or sold');
  });

  it('shows the config error with Retry, and a separate logs error', () => {
    const broken = render({}, { configs: { ok: false, error: 'db down' } });
    expect(broken).toContain('Unable to load postbacks');
    expect(broken).toContain('Retry');
    expect(broken).not.toContain('+ Add endpoint');
    const noLogs = render({}, { logs: { ok: false, error: 'db down' } });
    expect(noLogs).toContain('Voluum · Sold');
    expect(noLogs).toContain('Delivery logs unavailable');
  });
});
