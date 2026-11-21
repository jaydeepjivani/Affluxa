import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AffiliateNotificationSettings } from '@affluxa/shared';
import {
  toPortalDeliveryRows,
  toPortalNotificationView,
  type PortalNotificationView,
} from '@/lib/affiliate-portal/notifications-view';
import { PortalNotificationsScreen, type PortalNotificationsParams } from './page';

const AFF = '11111111-1111-4111-8111-111111111111';
const REASON = 'Internal: chargeback investigation #4471';

const base: AffiliateNotificationSettings = {
  affiliate_id: AFF,
  whatsapp_enabled: true,
  whatsapp_number: '+31612345678',
  verification_status: 'verified',
  admin_suspended: false,
  admin_suspension_reason: null,
  updated_at: '2026-11-19T09:00:00.000Z',
};

const shell = {
  user: { name: 'Sam de Vries', email: 'sam@example.com' },
  company: { name: 'Northwind Media', detail: '3 active campaigns · EUR' },
  brand: 'Affluxa',
  greeting: 'Good morning, Sam',
};

const deliveries = toPortalDeliveryRows(
  [
    { id: 'd1', affiliate_id: AFF, event_type: 'lead.sold', outcome: 'delivered', created_at: '2026-11-19T08:44:00.000Z', redacted_preview: 'Lead sold · €27.00' },
    { id: 'd2', affiliate_id: AFF, event_type: 'lead.payout_updated', outcome: 'failed', created_at: '2026-11-18T08:44:00.000Z', redacted_preview: null },
  ],
  (iso) => `at ${iso.slice(0, 10)}`,
);

function render(
  params: PortalNotificationsParams = {},
  settings: AffiliateNotificationSettings | null = base,
  over: Partial<Parameters<typeof PortalNotificationsScreen>[0]> = {},
) {
  const view: { ok: true; value: PortalNotificationView } | { ok: false; error: string } = settings
    ? { ok: true, value: toPortalNotificationView(settings) }
    : { ok: false, error: 'db down' };
  return renderToStaticMarkup(
    createElement(PortalNotificationsScreen, {
      shell,
      params,
      settings: view,
      deliveries: { ok: true, value: deliveries },
      ...over,
    }),
  );
}

describe('PortalNotificationsScreen', () => {
  it('renders the copy, the form with the exact field names and the effective status', () => {
    const html = render();
    expect(html).toContain('WhatsApp preference and limited delivery history. Admin suspension always overrides your opt-in.');
    expect(html).toContain('name="whatsapp_enabled"');
    expect(html).toContain('value="true"');
    expect(html).toContain('checked=""');
    expect(html).toContain('name="whatsapp_number"');
    expect(html).toContain('value="+31612345678"');
    expect(html).toContain('On — messages are being delivered');
    expect(html).toContain('✓ Verified');
    expect(html).toContain('You get messages when');
    expect(html).toContain('Affluxa hasn’t paused them');
    expect(html).not.toContain('name="affiliate_id"');
  });

  it('shows waiting-for-verification when on but unverified', () => {
    const html = render({}, { ...base, verification_status: 'unverified' });
    expect(html).toContain('Waiting for verification');
    expect(html).toContain('Not verified');
  });

  it('shows off when the switch is off', () => {
    const html = render({}, { ...base, whatsapp_enabled: false, whatsapp_number: null });
    expect(html).toContain('Turn on to receive WhatsApp messages.');
    expect(html).not.toContain('checked=""');
  });

  it('shows the admin override but never the suspension reason', () => {
    const html = render({}, { ...base, admin_suspended: true, admin_suspension_reason: REASON });
    expect(html).toContain('Off — suspended by Affluxa');
    expect(html).toContain('If an administrator suspends notifications, effective delivery stays off even when enabled here.');
    expect(html).not.toContain(REASON);
    expect(html).not.toContain('chargeback');
  });

  it('renders the recent notification logs preview and its empty / error states', () => {
    const html = render();
    expect(html).toContain('Recent notification logs');
    expect(html).toContain('href="/portal/notifications/logs"');
    expect(html).toContain('View all notification logs');
    expect(html).toContain('Lead sold · €27.00');
    expect(html).toContain('Payout changed');
    expect(html).toContain('Delivered');
    expect(html).toContain('Failed');
    expect(html).toContain('at 2026-11-19');
    expect(render({}, base, { deliveries: { ok: true, value: [] } })).toContain('No messages yet.');
    expect(render({}, base, { deliveries: { ok: false, error: 'x' } })).toContain('Notification logs unavailable');
    expect(html).toContain('Other notifications');
    expect(html).toContain('href="/portal/postbacks"');
    expect(html).toContain('href="/portal/settings"');
  });

  it('shows saved and error banners', () => {
    expect(render({ saved: '1' })).toContain('Your notification settings are up to date.');
    expect(render({ saved: '1' }, { ...base, admin_suspended: true })).toContain(
      'Saved — delivery stays off while Affluxa has notifications suspended.',
    );
    const failed = render({ error: 'whatsapp_number must be E.164 format (e.g. +15551234567).' });
    expect(failed).toContain('Couldn’t save.');
    expect(failed).toContain('whatsapp_number must be E.164 format (e.g. +15551234567).');
  });

  it('shows the load error without the form', () => {
    const html = render({}, null);
    expect(html).toContain('We couldn’t load your notification settings');
    expect(html).not.toContain('name="whatsapp_number"');
    expect(html).toContain('Retry');
    // The logs preview and the other links still render.
    expect(html).toContain('Lead sold · €27.00');
    expect(html).toContain('Other notifications');
  });

  it('shows only the latest five in the preview', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ ...deliveries[0], id: `m${i}`, preview: `Preview ${i}` }));
    const html = render({}, base, { deliveries: { ok: true, value: many } });
    expect(html).toContain('Preview 4');
    expect(html).not.toContain('Preview 5');
  });
});
