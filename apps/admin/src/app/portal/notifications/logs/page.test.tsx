import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AffiliateNotificationDeliverySummary } from '@affluxa/shared';
import { toPortalDeliveryRows, type PortalLogsParams } from '@/lib/affiliate-portal/notifications-view';
import { PortalNotificationLogsScreen } from './page';

const AFF = '11111111-1111-4111-8111-111111111111';
const shell = {
  user: { name: 'Sam de Vries', email: 'sam@example.com' },
  company: { name: 'Northwind Media', detail: '3 active campaigns · EUR' },
  brand: 'Affluxa',
  greeting: 'Good morning, Sam',
};

const row = (id: string, event_type: string, outcome: AffiliateNotificationDeliverySummary['outcome'], day: number, preview: string | null) => ({
  id,
  affiliate_id: AFF,
  event_type,
  outcome,
  created_at: `2026-11-${String(day).padStart(2, '0')}T08:00:00.000Z`,
  redacted_preview: preview,
});

const rows = toPortalDeliveryRows(
  [
    row('d1', 'lead.sold', 'delivered', 19, 'Lead CI4-L-884213 sold · 27.00 EUR'),
    row('d2', 'lead.payout_updated', 'failed', 18, 'Payout for CI4-L-884190 changed'),
    row('d3', 'lead.sold', 'skipped', 17, 'Lead CI4-L-884187 sold · 31.00 EUR'),
    row('d4', 'lead.sold', 'queued', 16, null),
  ],
  (iso) => `at ${iso.slice(0, 10)}`,
);

function render(params: PortalLogsParams = {}, deliveries: Parameters<typeof PortalNotificationLogsScreen>[0]['deliveries'] = { ok: true, value: rows }) {
  return renderToStaticMarkup(createElement(PortalNotificationLogsScreen, { shell, params, deliveries }));
}

describe('PortalNotificationLogsScreen', () => {
  it('renders every message with event, redacted preview, result and when', () => {
    const html = render();
    expect(html).toContain('Notification logs');
    expect(html).toContain('href="/portal/notifications"');
    expect(html).toContain('Lead CI4-L-884213 sold · 27.00 EUR');
    expect(html).toContain('Payout changed');
    for (const label of ['Delivered', 'Failed', 'Not sent', 'Queued']) expect(html).toContain(label);
    expect(html).toContain('at 2026-11-19');
    expect(html).toContain('4 of 4 messages · latest 20');
    expect(html).toContain('never customer details');
  });

  it('filters by result, event and search from the URL, keeping the other params in links', () => {
    const failed = render({ outcome: 'failed' });
    expect(failed).toContain('Payout for CI4-L-884190 changed');
    expect(failed).not.toContain('CI4-L-884213');
    expect(failed).toContain('name="outcome" value="failed"');

    const sold = render({ event: 'lead.sold', q: '884187' });
    expect(sold).toContain('CI4-L-884187');
    expect(sold).not.toContain('CI4-L-884213');
    expect(sold).toContain('href="/portal/notifications/logs?outcome=skipped&amp;event=lead.sold&amp;q=884187"');
    expect(sold).toContain('value="884187"');
    expect(sold).toContain('1 of 4 messages');
  });

  it('ignores unknown outcomes', () => {
    expect(render({ outcome: 'bogus' })).toContain('4 of 4 messages');
  });

  it('shows empty, no-match and error states', () => {
    expect(render({}, { ok: true, value: [] })).toContain('No messages yet.');
    expect(render({}, { ok: true, value: [] })).toContain('WhatsApp messages sent to you show up here.');
    expect(render({ outcome: 'sent' })).toContain('No messages with this result');
    expect(render({ q: 'nothing-like-this' })).toContain('No messages match these filters');
    const error = render({}, { ok: false, error: 'db down' });
    expect(error).toContain('Notification logs unavailable');
    expect(error).not.toContain('db down');
    expect(error).toContain('Retry');
  });
});
