import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { notificationSummary } from '@/lib/affiliate-portal/profile-view';
import { PortalSettingsScreen } from './page';

const shell = {
  user: { name: 'Sam de Vries', email: 'sam@example.com' },
  company: { name: 'Northwind Media', detail: '3 active campaigns · EUR' },
  brand: 'Affluxa',
  greeting: 'Good morning, Sam',
};
const noop = async () => {};
const region = { timezone: 'Europe/Amsterdam', currency: 'EUR (€)', now: '20 Nov 2026, 11:00' };
const settings = {
  affiliate_id: 'a1',
  whatsapp_enabled: true,
  whatsapp_number: '+31612345678',
  verification_status: 'verified' as const,
  admin_suspended: false,
  admin_suspension_reason: 'Internal note',
  event_preferences: { 'lead.sold': true, 'lead.accepted': false },
  updated_at: '2026-11-19T09:00:00.000Z',
  effective_opt_in: true,
};

function render(notifications: Parameters<typeof PortalSettingsScreen>[0]['notifications']) {
  return renderToStaticMarkup(createElement(PortalSettingsScreen, { shell, region, notifications, actions: { signOut: noop } }));
}

describe('/portal/settings', () => {
  it('summarises notifications and links to the Notifications page', () => {
    const html = render({ ok: true, value: notificationSummary(settings) });
    expect(html).toContain('Settings');
    expect(html).toContain('On — messages are being delivered');
    expect(html).toContain('+31 ••• 5678');
    expect(html).not.toContain('+31612345678');
    expect(html).toContain('Lead sold');
    expect(html).not.toContain('Internal note');
    expect(html).toContain('href="/portal/notifications"');
    expect(html).toContain('href="/portal/postbacks"');
  });

  it('shows region & format read-only and security links without any editable field', () => {
    const html = render({ ok: true, value: notificationSummary(settings) });
    expect(html).toContain('Europe/Amsterdam');
    expect(html).toContain('EUR (€)');
    expect(html).toContain('20 Nov 2026, 11:00');
    expect(html).toContain('Set by Affluxa');
    expect(html).toContain('href="/portal/profile#password"');
    expect(html).toContain('Sign out');
    expect(html).not.toMatch(/<input|<select|<textarea/);
    expect(html).toContain('aria-current="page"');
  });

  it('shows the suspended state and the load error', () => {
    expect(render({ ok: true, value: notificationSummary({ ...settings, admin_suspended: true, effective_opt_in: false }) })).toContain('Off — suspended by Affluxa');
    expect(render({ ok: false, error: 'boom' })).toContain('We couldn&#x27;t load your notification settings');
  });
});
