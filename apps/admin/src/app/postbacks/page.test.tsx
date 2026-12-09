import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PostbackConfig, PostbackLog } from '@affluxa/shared';
import { PostbacksListScreen } from './page';
import { NewPostbackScreen } from './new/page';
import { PostbackDispatchScreen } from './dispatch/page';
import { PostbackLogsScreen } from './logs/page';

const user = { name: 'Ada Lovelace', detail: 'admin' };
const AFF = '11111111-1111-4111-8111-111111111111';
const config: PostbackConfig = {
  id: '33333333-3333-4333-8333-333333333333',
  affiliate_id: AFF,
  campaign_id: null,
  name: 'Northwind · Sold',
  status: 'active',
  url_template: 'https://tracker.example/pb?click={click_id}&p={payout}',
  fire_on: ['lead.sold'],
  fire_on_status: [],
  http_method: 'GET',
  secret_header_name: 'X-Signature',
  has_secret: true,
  created_at: '2026-11-19T09:00:00.000Z',
  updated_at: '2026-11-19T09:00:00.000Z',
};
const log = (over: Partial<PostbackLog> = {}): PostbackLog => ({
  id: 'log-1',
  postback_config_id: config.id,
  affiliate_id: AFF,
  event_id: 'evt_1',
  event_type: 'lead.sold',
  external_lead_id: 'CI4-1001',
  attempt: 1,
  idempotency_key: 'idem-1',
  request_url_redacted: 'https://tracker.example/pb?click=c_1&p=30',
  request_method: 'GET',
  response_status: 200,
  response_body_redacted: 'ok',
  latency_ms: 120,
  outcome: 'success',
  error_message: null,
  created_at: '2026-11-19T10:00:00.000Z',
  ...over,
});
const failed = log({ id: 'log-2', event_id: 'evt_2', outcome: 'failed', response_status: 500, error_message: 'Upstream 500' });
const action = async () => {};

describe('postbacks list', () => {
  const list = (params: Record<string, string>, configs: Parameters<typeof PostbacksListScreen>[0]['configs'], logs: PostbackLog[] = []) =>
    renderToStaticMarkup(
      createElement(PostbacksListScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', params, configs, logs, affiliates: [{ id: AFF, name: 'Northwind Media' }], campaigns: [] }),
    );

  it('renders configs with names, last delivery, KPIs and the failure banner', () => {
    const html = list({}, { ok: true, value: [config] }, [failed, log()]);
    expect(html).toContain('Northwind · Sold');
    expect(html).toContain('tracker.example');
    expect(html).toContain('Northwind Media');
    expect(html).toContain('All campaigns');
    expect(html).toContain('Success rate');
    expect(html).toContain('50%');
    expect(html).toContain('href="/postbacks/logs?outcome=failed"');
    expect(html).toContain('href="/postbacks?status=disabled"');
    expect(html).toContain('href="/postbacks/new"');
    expect(html).toContain('name="q"');
  });

  it('keeps banners, filters and states', () => {
    expect(list({ saved: '1' }, { ok: true, value: [config] })).toContain('Postback configuration saved.');
    expect(list({ error: 'boom' }, { ok: true, value: [config] })).toContain('Postback error');
    expect(list({}, { ok: true, value: [] })).toContain('No postbacks');
    expect(list({ status: 'disabled' }, { ok: true, value: [config] })).toContain('No postbacks match these filters');
    expect(list({ q: 'nomatch' }, { ok: true, value: [config] })).not.toContain('Northwind · Sold</b>');
    expect(list({}, { ok: false, error: 'db down', status: 500 } as never)).toContain('Unable to load configs');
  });
});

describe('new postback', () => {
  it('renders the form with pickers and the error state', () => {
    const html = renderToStaticMarkup(
      createElement(NewPostbackScreen, { user, brand: 'AFFLUXA', error: 'url_template must use http or https.', affiliates: [{ id: AFF, name: 'Northwind Media' }], campaigns: [], action }),
    );
    expect(html).toContain('Add new postback');
    expect(html).toContain('Could not save postback');
    expect(html).toContain('Northwind Media');
    for (const name of ['name', 'affiliate_id', 'campaign_id', 'url_template', 'fire_on', 'fire_on_status', 'http_method', 'status', 'secret_header_name', 'secret_value']) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toContain('value="lead.accepted"');
    expect(html).toContain('value="sold"');
  });

  it('offers a UUID fallback when the campaign picker is truncated', () => {
    const render = (campaignsTruncated: boolean) =>
      renderToStaticMarkup(
        createElement(NewPostbackScreen, { user, brand: 'AFFLUXA', affiliates: [], campaigns: [{ id: config.id, name: 'Solar NL' }], campaignsTruncated, action }),
      );
    expect(render(true)).toContain('Other campaign (enter UUID)');
    expect(render(false)).not.toContain('Other campaign (enter UUID)');
    expect(render(false)).toContain('name="campaign_id"');
  });
});

describe('manual dispatch', () => {
  const screen = (params: Record<string, string>, configs: Parameters<typeof PostbackDispatchScreen>[0]['configs']) =>
    renderToStaticMarkup(
      createElement(PostbackDispatchScreen, {
        user,
        brand: 'AFFLUXA',
        params,
        configs,
        recent: { [config.id]: [{ id: 'log-1', outcome: 'success', summary: 'lead.sold · HTTP 200', when: '19 Nov' }] },
        names: { [AFF]: 'Northwind Media' },
        action,
      }),
    );

  it('renders the form, plan, config card and recent attempts', () => {
    const html = screen({ external_lead_id: 'CI4-1001' }, { ok: true, value: [config] });
    for (const name of ['postback_config_id', 'event_type', 'event_id', 'external_lead_id', 'click_id', 'payout', 'currency']) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toContain('value="CI4-1001"');
    expect(html).toContain('Will send a real request');
    expect(html).toContain('Northwind Media');
    expect(html).toContain('HTTP 200');
    expect(html).toContain(`href="/postbacks/logs?config=${config.id}"`);
  });

  it('keeps banners and states', () => {
    expect(screen({ dispatched: '1', outcome: 'success' }, { ok: true, value: [config] })).toContain('Dispatch recorded (success).');
    expect(screen({ error: 'nope' }, { ok: true, value: [config] })).toContain('Dispatch failed');
    expect(screen({}, { ok: true, value: [] })).toContain('No postbacks configured');
    expect(screen({}, { ok: false, error: 'db down', status: 500 } as never)).toContain('Unable to load configs');
    expect(screen({ event_type: 'lead.accepted' }, { ok: true, value: [config] })).toContain('Will be logged as skipped');
  });
});

describe('dispatch logs', () => {
  const screen = (params: Record<string, string>, logs: Parameters<typeof PostbackLogsScreen>[0]['logs'], countLogs: PostbackLog[] | null = null) =>
    renderToStaticMarkup(createElement(PostbackLogsScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', params, logs, countLogs, configs: [config] }));

  it('renders attempts with outcome tabs and filters', () => {
    const html = renderToStaticMarkup(
      createElement(PostbackLogsScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'UTC',
        params: {},
        logs: { ok: true, value: [failed, log({ lead_status: 'sold' })] },
        countLogs: [failed, log()],
        configs: [config],
        leadIds: { 'CI4-1001': '77777777-7777-4777-8777-777777777777' },
      }),
    );
    expect(html).toContain('evt_1');
    expect(html).toContain('evt_2');
    expect(html).toContain('120 ms');
    expect(html).toContain('href="/postbacks/logs?outcome=failed"');
    expect(html).toContain('href="/postbacks/logs?outcome=duplicate"');
    for (const name of ['q', 'config', 'pageSize']) expect(html).toContain(`name="${name}"`);
    expect(html).toContain('lead.sold · sold · Northwind · Sold');
    expect(html).toContain('77777777-7777-4777-8777-777777777777');
    expect(html).toContain('aria-label="Copy event id"');
    expect(html).toContain('aria-label="Copy Affluxa lead id"');
    expect(html).toContain('href="/leads/77777777-7777-4777-8777-777777777777"');
    expect(html).not.toContain('URL (redacted)');
    expect(html).not.toContain('…');
  });

  it('filters by config and keeps states', () => {
    expect(screen({ config: 'other' }, { ok: true, value: [log()] })).toContain('No attempts match these filters.');
    expect(screen({}, { ok: true, value: [] })).toContain('No dispatch logs');
    expect(screen({}, { ok: false, error: 'db down', status: 500 } as never)).toContain('Unable to load logs');
    expect(screen({ outcome: 'failed' }, { ok: true, value: [failed] })).toContain('name="outcome" value="failed"');
  });
});
