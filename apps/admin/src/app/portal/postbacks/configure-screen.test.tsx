import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PortalPostbackConfigureScreen } from './configure-screen';
import { AFF, CAMP, SECRET, config, logs, paused, shell } from './test-fixtures';

function render(over: Partial<Parameters<typeof PortalPostbackConfigureScreen>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(PortalPostbackConfigureScreen, {
      shell: { ...shell, greeting: 'Postbacks / New endpoint' },
      editId: null,
      affiliateId: AFF,
      timezone: 'Europe/Amsterdam',
      configs: { ok: true, value: [config, paused] },
      logs: null,
      campaigns: [{ id: CAMP, name: 'Solar NL' }],
      ...over,
    }),
  );
}

const FIELDS = ['name', 'campaign_id', 'url_template', 'fire_on', 'fire_on_status', 'http_method', 'status', 'secret_header_name', 'secret_value'];

describe('PortalPostbackConfigureScreen', () => {
  it('renders the add form with the exact field names and no id', () => {
    const html = render();
    expect(html).toContain('Postbacks / New endpoint');
    expect(html).toContain('<h1');
    expect(html).toContain('Add endpoint');
    expect(html).toContain('← Back to postbacks');
    for (const name of FIELDS) expect(html).toContain(`name="${name}"`);
    expect(html).not.toContain('name="id"');
    expect(html).not.toContain('name="affiliate_id"');
    expect(html).toContain('value="lead.accepted"');
    expect(html).toContain('value="sold"');
    expect(html).toContain('Buyer accepted the lead');
    expect(html).toContain('Fires only when the lead status is sold.');
    expect(html).not.toContain('Buyer rejected after review');
    expect(html).not.toContain('Payout changed');
    expect(html).not.toContain('Status changed');
    expect(html).toContain('Only campaigns you’re actively assigned to');
    expect(html).toContain('Macros · click to add');
    expect(html).toContain('URL safety');
    expect(html).toContain('Enter an endpoint URL to check it.');
    expect(html).toContain('Example · a sold lead from your click');
    expect(html).toContain('We store it and never show it again');
    expect(html).toContain('href="/portal/postbacks"');
    expect(html).not.toContain('Changes apply to new events');
    expect(html).not.toContain('Recent attempts');
  });

  it('renders the edit form prefilled, with a blank write-only secret and recent attempts', () => {
    const html = render({ editId: config.id, logs: { ok: true, value: logs } });
    expect(html).toContain('Edit “Voluum · Sold”');
    expect(html).toContain(`name="id" value="${config.id}"`);
    expect(html).toContain('value="lead.accepted"');
    expect(html).toContain('value="sold"');
    expect(html).not.toContain('value="lead.sold,lead.payout_updated"');
    expect(html).not.toContain('Payout changed');
    expect(html).toContain('Secret set · leave blank to keep');
    expect(html).toContain('Save changes');
    expect(html).toContain('Changes apply to new events');
    expect(html).toMatch(/name="secret_value"[^>]*value=""/);
    // Live checks + preview for the stored template.
    expect(html).toContain('Uses http or https');
    expect(html).toContain('GET</span>https://track.example.com/pb?cid=');
    expect(html).toContain('X-NW-Signature: ••••••');
    // Recent attempts for this endpoint only (log-3 belongs to the paused one).
    expect(html).toContain('Recent attempts');
    expect(html).toContain(`href="/portal/postbacks/logs?config=${config.id}"`);
    expect(html).toContain('Failed');
    expect(html).not.toContain('Not sent');
    expect(html).not.toContain(SECRET);
    expect(html).not.toContain('CI4-L-884213');
  });

  it('shows no recent attempts and a logs error while editing', () => {
    expect(render({ editId: paused.id, logs: { ok: true, value: [] } })).toContain('No deliveries yet');
    expect(render({ editId: config.id, logs: { ok: false, error: 'db down' } })).toContain('Delivery logs unavailable');
  });

  it('warns when the stored campaign is not an active assignment', () => {
    const html = render({ editId: config.id, campaigns: [] });
    expect(html).toContain('This campaign isn’t one of your active campaigns — saving may be refused.');
  });

  it('shows a refused save', () => {
    const html = render({ error: 'campaign_id must be an active assignment for this affiliate.' });
    expect(html).toContain('Couldn’t save.');
    expect(html).toContain('campaign_id must be an active assignment for this affiliate.');
    expect(render({ error: 'FORBIDDEN' })).toContain('You don’t have permission to do that.');
  });

  it('shows not found for an unknown or foreign id, without the form', () => {
    const html = render({ editId: '99999999-9999-4999-8999-999999999999' });
    expect(html).toContain('Postback not found.');
    expect(html).toContain('Back to postbacks');
    expect(html).not.toContain('name="url_template"');
  });

  it('shows the config error with Retry, without the form', () => {
    const html = render({ editId: config.id, configs: { ok: false, error: 'db down' } });
    expect(html).toContain('Unable to load postbacks');
    expect(html).toContain(`href="/portal/postbacks/${config.id}"`);
    expect(html).not.toContain('name="url_template"');
  });
});
