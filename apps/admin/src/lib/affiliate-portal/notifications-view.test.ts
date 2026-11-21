import { describe, expect, it } from 'vitest';
import { validateAffiliateNotificationWrite, type AffiliateNotificationSettings } from '@affluxa/shared';
import {
  deliveryCounts,
  deliveryEventOptions,
  filterPortalDeliveries,
  parseLogsParams,
  deliveryChecklist,
  effectiveStatus,
  notificationSavedMessage,
  portalNotificationPayload,
  toPortalDeliveryRows,
  toPortalNotificationView,
} from './notifications-view';

const settings: AffiliateNotificationSettings = {
  affiliate_id: '11111111-1111-4111-8111-111111111111',
  whatsapp_enabled: true,
  whatsapp_number: '+31612345678',
  verification_status: 'verified',
  admin_suspended: true,
  admin_suspension_reason: 'secret admin note',
  event_preferences: { 'lead.sold': true },
  updated_at: '2026-11-19T09:00:00.000Z',
};

function form(entries: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

describe('notifications-view', () => {
  it('drops admin-only fields and recomputes the effective opt-in', () => {
    const view = toPortalNotificationView(settings);
    expect(view).not.toHaveProperty('admin_suspension_reason');
    expect(view).not.toHaveProperty('affiliate_id');
    expect(JSON.stringify(view)).not.toContain('secret admin note');
    expect(view.effective_opt_in).toBe(false);
    expect(toPortalNotificationView({ ...settings, admin_suspended: false }).effective_opt_in).toBe(true);
  });

  it('builds the PUT payload: checkbox → boolean, blank number → null', () => {
    expect(portalNotificationPayload(form({ whatsapp_enabled: 'true', whatsapp_number: ' +31612345678 ' }))).toEqual({
      whatsapp_enabled: true,
      whatsapp_number: '+31612345678',
    });
    expect(portalNotificationPayload(form({ whatsapp_number: '' }))).toEqual({ whatsapp_enabled: false, whatsapp_number: null });
    // Must never post a truthy string for "off".
    expect(portalNotificationPayload(form({ whatsapp_enabled: 'false' })).whatsapp_enabled).toBe(false);
    expect(validateAffiliateNotificationWrite(portalNotificationPayload(form({ whatsapp_enabled: 'true' }))).ok).toBe(false);
  });

  it('describes the effective status in the same order as effectiveWhatsAppOptIn', () => {
    const live = { whatsapp_enabled: true, whatsapp_number: '+31612345678', verification_status: 'verified' as const, admin_suspended: false };
    expect(effectiveStatus(live, 'Affluxa').tone).toBe('ok');
    expect(effectiveStatus({ ...live, verification_status: 'pending' }, 'Affluxa').tone).toBe('warn');
    expect(effectiveStatus({ ...live, whatsapp_enabled: false }, 'Affluxa').tone).toBe('off');
    expect(effectiveStatus({ ...live, admin_suspended: true }, 'Affluxa')).toMatchObject({ tone: 'bad', title: 'Off — suspended by Affluxa' });
  });

  it('ticks the checklist', () => {
    const items = deliveryChecklist({ whatsapp_enabled: true, verification_status: 'unverified', admin_suspended: false }, 'Affluxa');
    expect(items.map((item) => item.ok)).toEqual([true, false, true]);
  });

  it('picks the saved message', () => {
    expect(notificationSavedMessage(undefined, null, 'Affluxa')).toBeNull();
    expect(notificationSavedMessage('1', { admin_suspended: false, whatsapp_enabled: true, verification_status: 'pending' }, 'Affluxa')?.detail).toContain(
      'verified',
    );
  });

  it('sorts newest first, caps and keeps only summary fields', () => {
    const rows = toPortalDeliveryRows(
      [
        { id: 'a', affiliate_id: 'x', event_type: 'lead.sold', outcome: 'sent', created_at: '2026-11-01T00:00:00Z', redacted_preview: null },
        { id: 'b', affiliate_id: 'x', event_type: 'custom', outcome: 'skipped', created_at: '2026-11-02T00:00:00Z', redacted_preview: 'p' },
      ],
      (iso) => iso,
      1,
    );
    expect(rows).toEqual([
      { id: 'b', event_type: 'custom', eventLabel: 'custom', outcome: 'skipped', outcomeLabel: 'Not sent', preview: 'p', when: '2026-11-02T00:00:00Z' },
    ]);
  });

  it('parses the logs URL params', () => {
    expect(parseLogsParams({ outcome: 'failed', event: ' lead.sold ', q: '  884 ' })).toEqual({ outcome: 'failed', event: 'lead.sold', q: '884' });
    expect(parseLogsParams({ outcome: 'dead_letter' }).outcome).toBe('');
    expect(parseLogsParams({ q: 'x'.repeat(500) }).q).toHaveLength(100);
  });

  it('filters, counts and lists events', () => {
    const rows = toPortalDeliveryRows(
      [
        { id: 'a', affiliate_id: 'x', event_type: 'lead.sold', outcome: 'delivered', created_at: '2026-11-01T00:00:00Z', redacted_preview: 'Lead CI4-1 sold' },
        { id: 'b', affiliate_id: 'x', event_type: 'custom.event', outcome: 'failed', created_at: '2026-11-02T00:00:00Z', redacted_preview: null },
      ],
      (iso) => iso,
    );
    expect(filterPortalDeliveries(rows, { event: 'lead.sold', q: '' }).map((r) => r.id)).toEqual(['a']);
    expect(filterPortalDeliveries(rows, { event: '', q: 'ci4-1' }).map((r) => r.id)).toEqual(['a']);
    expect(filterPortalDeliveries(rows, { event: '', q: 'custom' }).map((r) => r.id)).toEqual(['b']);
    expect(deliveryCounts(rows)).toEqual({ total: 2, delivered: 1, failed: 1, skipped: 0 });
    const options = deliveryEventOptions(rows);
    expect(options).toContainEqual({ value: 'lead.sold', label: 'Lead sold' });
    expect(options).toContainEqual({ value: 'custom.event', label: 'custom.event' });
  });
});
