import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PostbackConfig, PostbackLog } from '@affluxa/shared';
import { PortalPostbacksScreen, type PortalPostbacksParams } from './page';

const AFF = '11111111-1111-4111-8111-111111111111';
const CAMP = '22222222-2222-4222-8222-222222222222';
const SECRET = 'super-secret-value-123';

const config: PostbackConfig & { secret_value?: string } = {
  id: '33333333-3333-4333-8333-333333333333',
  affiliate_id: AFF,
  campaign_id: CAMP,
  name: 'Voluum · Sold',
  status: 'active',
  url_template: 'https://track.example.com/pb?cid={click_id}&payout={payout}',
  fire_on: ['lead.sold', 'lead.payout_updated'],
  http_method: 'GET',
  secret_header_name: 'X-NW-Signature',
  has_secret: true,
  created_at: '2026-11-19T09:00:00.000Z',
  updated_at: '2026-11-19T09:00:00.000Z',
  // Defence in depth: even if a secret slipped into the row, it must not render.
  secret_value: SECRET,
};
const paused: PostbackConfig = {
  ...config,
  id: '44444444-4444-4444-8444-444444444444',
  name: 'Staging · Accepted',
  campaign_id: null,
  status: 'disabled',
  fire_on: ['lead.accepted'],
  secret_header_name: null,
  has_secret: false,
};

const log = (over: Partial<PostbackLog> = {}): PostbackLog => ({
  id: 'log-1',
  postback_config_id: config.id,
  affiliate_id: AFF,
  event_id: 'evt_884213_1',
  event_type: 'lead.sold',
  external_lead_id: 'CI4-L-884213',
  attempt: 1,
  idempotency_key: 'idem-key-1',
  request_url_redacted: 'https://track.example.com/pb?cid=ck_1&payout=24.5',
  request_method: 'GET',
  response_status: 200,
  response_body_redacted: '{"ok":true}',
  latency_ms: 212,
  outcome: 'success',
  error_message: null,
  created_at: '2026-11-19T08:44:00.000Z',
  ...over,
});

const logs = [
  log(),
  log({ id: 'log-2', outcome: 'failed', response_status: 503, error_message: 'HTTP 503', latency_ms: 5012 }),
  log({ id: 'log-3', postback_config_id: paused.id, event_type: 'lead.accepted', outcome: 'skipped', response_status: null, error_message: 'disabled' }),
];

const shell = {
  user: { name: 'Sam de Vries', email: 'sam@example.com' },
  company: { name: 'Northwind Media', detail: '1 active campaign · EUR' },
  brand: 'Affluxa',
  greeting: 'Good morning, Sam',
};

function render(
  params: PortalPostbacksParams = {},
  over: Partial<Parameters<typeof PortalPostbacksScreen>[0]> = {},
) {
  return renderToStaticMarkup(
    createElement(PortalPostbacksScreen, {
      shell,
      params,
      affiliateId: AFF,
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
    // Pause / resume posts only id + status.
    expect(html).toContain('name="status" value="disabled"');
    expect(html).toContain('name="status" value="active"');
    expect(html).toContain('href="/portal/postbacks?edit=33333333-3333-4333-8333-333333333333#ppb-form"');
  });

  it('never renders secrets, lead references or idempotency internals', () => {
    const html = render({ edit: config.id });
    expect(html).not.toContain(SECRET);
    expect(html).not.toContain('CI4-L-884213');
    expect(html).not.toContain('idem-key-1');
    expect(html).not.toContain('name="affiliate_id"');
  });

  it('shows delivery history with outcome tabs and counts', () => {
    const html = render();
    expect(html).toContain('Delivery history');
    expect(html).toContain('Delivered');
    expect(html).toContain('Not sent');
    expect(html).toContain('href="/portal/postbacks?outcome=failed#ppb-history"');
    expect(html).toContain('https://track.example.com/pb?cid=ck_1&amp;payout=24.5');
    expect(html).toContain('5.0 s');
  });

  it('filters history by outcome', () => {
    const html = render({ outcome: 'failed' });
    expect(html).toContain('5.0 s');
    expect(html).not.toContain('212 ms');
  });

  it('opens the add form with the exact field names', () => {
    const html = render({ new: '1' });
    expect(html).toContain('Add endpoint');
    for (const name of ['name', 'campaign_id', 'url_template', 'fire_on', 'http_method', 'status', 'secret_header_name', 'secret_value']) {
      expect(html).toContain(`name="${name}"`);
    }
    // Only the two pause/resume forms carry an id; the add form has none.
    expect(html.match(/name="id"/g)).toHaveLength(2);
    expect(html).toContain('value="lead.sold"');
    expect(html).toContain('Only campaigns you’re actively assigned to');
  });

  it('opens the edit form prefilled, with a blank write-only secret', () => {
    const html = render({ edit: config.id });
    expect(html).toContain('Edit “Voluum · Sold”');
    expect(html).toContain(`name="id" value="${config.id}"`);
    expect(html).toContain('value="lead.sold,lead.payout_updated"');
    expect(html).toContain('Secret set · leave blank to keep');
    expect(html).toContain('Save changes');
    expect(html).toMatch(/name="secret_value"[^>]*value=""/);
  });

  it('shows saved and error banners', () => {
    expect(render({ saved: 'disabled' })).toContain('Endpoint paused.');
    expect(render({ saved: 'created' })).toContain('Endpoint added.');
    const failed = render({ new: '1', error: 'campaign_id must be an active assignment for this affiliate.' });
    expect(failed).toContain('Couldn’t save.');
    expect(failed).toContain('campaign_id must be an active assignment for this affiliate.');
    expect(render({ error: 'FORBIDDEN' })).toContain('You don’t have permission to do that.');
  });

  it('shows empty states', () => {
    const html = render({}, { configs: { ok: true, value: [] }, logs: { ok: true, value: [] } });
    expect(html).toContain('No postbacks yet');
    expect(html).toContain('No deliveries yet');
  });

  it('shows the config error without the form, and a separate logs error', () => {
    const broken = render({ new: '1' }, { configs: { ok: false, error: 'db down' } });
    expect(broken).toContain('Unable to load postbacks');
    expect(broken).not.toContain('name="url_template"');
    const noLogs = render({}, { logs: { ok: false, error: 'db down' } });
    expect(noLogs).toContain('Voluum · Sold');
    expect(noLogs).toContain('Delivery history unavailable');
  });
});
