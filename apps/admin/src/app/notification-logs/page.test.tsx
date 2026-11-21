import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { NotificationLog } from '@affluxa/shared';
import { NotificationLogsScreen } from './page';
import { WhatsAppScreen } from '../whatsapp/page';

const user = { name: 'Ada Lovelace', detail: 'admin' };
const AFF = '11111111-1111-4111-8111-111111111111';
const now = '2026-11-20T10:00:00.000Z';
const log = (over: Partial<NotificationLog> = {}): NotificationLog => ({
  id: 'log-1',
  queue_id: 'q-1',
  affiliate_id: AFF,
  event_type: 'lead.sold',
  event_id: 'evt_1',
  template_id: 't-1',
  phone_redacted: '***5678',
  attempt: 1,
  request_redacted: { body: 'Lead CI4-1 sold' },
  response_redacted: { idMessage: 'abc' },
  outcome: 'delivered',
  error_message: null,
  created_at: '2026-11-20T09:00:00.000Z',
  ...over,
});
const failed = log({ id: 'log-2', attempt: 2, outcome: 'failed', error_message: 'provider timeout' });
const noop = async () => {};

describe('notification logs', () => {
  const screen = (params: Record<string, string>, logs: NotificationLog[] | null, countLogs: NotificationLog[] | null = logs) =>
    renderToStaticMarkup(createElement(NotificationLogsScreen, { user, brand: 'AFFLUXA', timezone: 'UTC', now, params, logs, countLogs, affiliates: [{ id: AFF, name: 'Northwind Media' }] }));

  it('renders logs with names, outcomes, KPIs and all filters', () => {
    const html = screen({}, [log(), failed]);
    expect(html).toContain('Northwind Media');
    expect(html).toContain('lead.sold');
    expect(html).toContain('provider timeout');
    expect(html).toContain('***5678');
    expect(html).toContain('Accepted by provider');
    expect(html).toContain('50.0%');
    for (const name of ['q', 'affiliate_id', 'phone', 'event_type', 'from', 'to', 'pageSize']) expect(html).toContain(`name="${name}"`);
    expect(html).toContain('href="/notification-logs?status=dead_letter"');
    expect(html).toContain('from=2026-11-19T10%3A00');
  });

  it('keeps status filter and empty states', () => {
    expect(screen({ status: 'failed' }, [failed], [log(), failed])).toContain('name="status" value="failed"');
    expect(screen({}, [])).toContain('No notification logs');
    expect(screen({ phone: '0000' }, [])).toContain('No logs match these filters');
  });

  it('links the CSV export with the current filters', () => {
    const html = screen({ status: 'failed', phone: '5678', pageSize: '25' }, [failed], [log(), failed]);
    expect(html).toContain('href="/api/notification-logs/export?phone=5678&amp;status=failed"');
    expect(screen({}, [])).not.toContain('Export CSV');
  });

  it('shows a load error instead of the table', () => {
    const html = screen({}, null, null);
    expect(html).toContain('Unable to load notification logs');
    expect(html).toContain('Sends keep running; only the log view failed.');
    expect(html).not.toContain('Export CSV');
    expect(html).not.toContain('Accepted by provider');
  });
});

describe('whatsapp', () => {
  const screen = (query: Record<string, string> = {}) =>
    renderToStaticMarkup(
      createElement(WhatsAppScreen, {
        user,
        brand: 'AFFLUXA',
        timezone: 'UTC',
        query,
        settings: {
          id: 's',
          instance_id: '1101',
          api_url: 'https://api.green-api.com',
          has_token: true,
          token_last4: 'a9f3',
          has_webhook_secret: true,
          connection_status: 'connected',
          last_tested_at: now,
          last_error_redacted: null,
          is_enabled: true,
          updated_at: now,
        },
        templates: [{ id: 't-1', name: 'Sold', event_type: 'lead.sold', body: 'Lead {external_lead_id} sold', version: 2, status: 'active', created_by: null, created_at: now, updated_at: now }],
        rules: [{ id: 'r-1', name: 'All sold', event_type: 'lead.sold', enabled: true, template_id: 't-1', campaign_ids: [], require_verified: true, require_opt_in: true, created_at: now, updated_at: now }],
        queue: [],
        prefs: [{ affiliate_id: AFF, whatsapp_enabled: true, whatsapp_number: '+31612345678', verification_status: 'verified', admin_suspended: false, updated_at: now }],
        affiliates: [{ id: AFF, name: 'Northwind Media' }],
        campaigns: [],
        actions: { saveSettings: noop, test: noop, worker: noop, template: noop, rule: noop, affiliate: noop },
      }),
    );

  it('renders every section with the same form fields', () => {
    const html = screen();
    for (const name of ['instance_id', 'api_url', 'api_token', 'webhook_secret', 'is_enabled']) expect(html).toContain(`name="${name}"`);
    for (const name of ['name', 'event_type', 'body', 'status', 'change_note']) expect(html).toContain(`name="${name}"`);
    for (const name of ['template_id', 'campaign_ids', 'enabled', 'require_opt_in', 'require_verified']) expect(html).toContain(`name="${name}"`);
    for (const name of ['affiliate_id', 'verification_status', 'admin_suspended', 'admin_suspension_reason']) expect(html).toContain(`name="${name}"`);
    expect(html).toContain('saved …a9f3');
    expect(html).toContain('Run worker tick');
    expect(html).toContain('Test connection');
    expect(html).toContain('Northwind Media');
    expect(html).toContain('***5678');
    expect(html).toContain('Receives');
    expect(html).toContain('Queue empty');
    expect(html).toContain('Who gets a message?');
  });

  it('shows the action results', () => {
    expect(screen({ saved: 'template' })).toContain('Template created.');
    expect(screen({ error: 'bad token' })).toContain('bad token');
    expect(screen({ tested: 'connected' })).toContain('Connection test: Connected.');
    expect(screen({ worker: '3' })).toContain('Worker tick processed 3 queue item(s).');
  });
});
