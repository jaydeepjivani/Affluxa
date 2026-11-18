import { describe, expect, it } from 'vitest';
import {
  applyDeliveryStatusTransition,
  computeRetryDelayMs,
  mapGreenApiWebhookStatus,
  processNotificationQueueItem,
  type GreenApiClient,
  type NotificationQueueItem,
} from './whatsapp-queue';
import type { AffiliateNotificationSettings } from './affiliate-notifications';
import type { NotificationRule } from './whatsapp-rules';
import type { NotificationTemplate } from './whatsapp-templates';
import { WhatsAppMemoryStore } from './whatsapp-store';
import { hashWebhookSecret, verifyGreenApiWebhookSecret } from './whatsapp-green-api';

function baseItem(
  overrides: Partial<NotificationQueueItem> = {},
): NotificationQueueItem {
  const now = new Date().toISOString();
  return {
    id: 'q1',
    integration_id: 'int1',
    lead_id: 'lead1',
    external_lead_id: 'ext-1',
    event_id: 'evt-1',
    event_type: 'lead.sold',
    status: 'processing',
    delivery_status: 'queued',
    attempts: 1,
    max_attempts: 5,
    affiliate_id: 'aff1',
    campaign_id: 'camp1',
    template_id: null,
    rule_id: null,
    phone_redacted: null,
    rendered_body_redacted: null,
    provider_message_id: null,
    next_attempt_at: now,
    locked_at: now,
    last_error_redacted: null,
    payload_redacted: {},
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

const prefs: AffiliateNotificationSettings = {
  affiliate_id: 'aff1',
  whatsapp_enabled: true,
  whatsapp_number: '+15551234567',
  verification_status: 'verified',
  admin_suspended: false,
  event_preferences: { 'lead.sold': true },
  updated_at: new Date().toISOString(),
};

const rule: NotificationRule = {
  id: 'rule1',
  name: 'Sold default',
  event_type: 'lead.sold',
  enabled: true,
  template_id: 'tpl1',
  campaign_ids: [],
  require_verified: true,
  require_opt_in: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const template: NotificationTemplate = {
  id: 'tpl1',
  name: 'Sold',
  event_type: 'lead.sold',
  body: 'Sold {external_lead_id} payout {payout} {currency}',
  version: 1,
  status: 'active',
  created_by: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe('whatsapp queue + delivery', () => {
  it('uses exponential retry backoff', () => {
    expect(computeRetryDelayMs(1)).toBe(30_000);
    expect(computeRetryDelayMs(2)).toBe(120_000);
    expect(computeRetryDelayMs(3)).toBe(480_000);
  });

  it('does not mislabel API acceptance as delivery', () => {
    expect(mapGreenApiWebhookStatus('accepted')).toBe('accepted');
    expect(mapGreenApiWebhookStatus('delivered')).toBe('delivered');
    expect(mapGreenApiWebhookStatus('noAccount')).toBe('failed');
    expect(mapGreenApiWebhookStatus('notInGroup')).toBe('failed');
    expect(mapGreenApiWebhookStatus('suspended')).toBe('failed');
    expect(applyDeliveryStatusTransition('accepted', 'delivered')).toBe(
      'delivered',
    );
    expect(applyDeliveryStatusTransition('delivered', 'accepted')).toBe(
      'delivered',
    );
  });

  it('reclaims stale processing locks for retry', () => {
    const store = new WhatsAppMemoryStore();
    store.enqueueSold({
      integration_id: 'int1',
      lead_id: null,
      external_lead_id: 'ext-stale',
      event_id: 'evt-stale',
      affiliate_id: 'aff1',
    });
    const first = store.claimBatch(1);
    expect(first).toHaveLength(1);
    // Still locked → not reclaimable with long stale window
    expect(store.claimBatch(1, 60_000)).toHaveLength(0);
    // Force stale locked_at
    store.updateQueueItem(first[0]!.id, {
      locked_at: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
    });
    const reclaimed = store.claimBatch(1, 15 * 60 * 1000);
    expect(reclaimed).toHaveLength(1);
    expect(reclaimed[0]!.attempts).toBe(2);
  });

  it('skips when admin suspended overrides opt-in', async () => {
    const client: GreenApiClient = {
      testConnection: async () => ({ ok: true, status: 'connected' }),
      sendText: async () => {
        throw new Error('should not send');
      },
    };
    const result = await processNotificationQueueItem({
      item: baseItem(),
      settings: { ...prefs, admin_suspended: true },
      rules: [rule],
      templates: new Map([['tpl1', template]]),
      provider_enabled: true,
      client,
    });
    expect(result.action).toBe('skipped');
    if (result.action === 'skipped') {
      expect(result.reason).toBe('admin_suspended');
    }
  });

  it('marks provider API success as accepted not delivered', async () => {
    const client: GreenApiClient = {
      testConnection: async () => ({ ok: true, status: 'connected' }),
      sendText: async () => ({
        ok: true,
        provider_message_id: 'msg-1',
        acceptance: 'accepted',
        raw_redacted: { idMessage: 'msg-1' },
      }),
    };
    const result = await processNotificationQueueItem({
      item: baseItem(),
      settings: prefs,
      rules: [rule],
      templates: new Map([['tpl1', template]]),
      provider_enabled: true,
      payout: 10,
      currency: 'USD',
      client,
    });
    expect(result.action).toBe('accepted');
    if (result.action === 'accepted') {
      expect(result.delivery_status).toBe('accepted');
      expect(result.provider_message_id).toBe('msg-1');
    }
  });

  it('retries without duplicating enqueue keys and dead-letters after max attempts', async () => {
    const store = new WhatsAppMemoryStore();
    expect(
      store.enqueueSold({
        integration_id: 'int1',
        lead_id: 'l1',
        external_lead_id: 'ext-1',
        event_id: 'evt-1',
        affiliate_id: 'aff1',
      }),
    ).toBe('queued');
    expect(
      store.enqueueSold({
        integration_id: 'int1',
        lead_id: 'l1',
        external_lead_id: 'ext-1',
        event_id: 'evt-1',
        affiliate_id: 'aff1',
      }),
    ).toBe('duplicate');

    const failing: GreenApiClient = {
      testConnection: async () => ({ ok: true, status: 'connected' }),
      sendText: async () => ({
        ok: false,
        error: 'provider_down',
        retryable: true,
        raw_redacted: { error: 'provider_down' },
      }),
    };

    store.seedPreference(prefs);
    store.rules.set(rule.id, rule);
    store.templates.set(template.id, template);

    for (let i = 0; i < 5; i += 1) {
      // Make the item claimable immediately (backoff is covered separately).
      const pending = [...store.queue.values()][0]!;
      store.updateQueueItem(pending.id, {
        next_attempt_at: store.nowIso(),
        status: pending.status === 'dead_letter' ? 'dead_letter' : 'failed',
      });
      if (i === 0) {
        store.updateQueueItem(pending.id, { status: 'pending' });
      }
      const claimed = store.claimBatch(1);
      expect(claimed).toHaveLength(1);
      const result = await processNotificationQueueItem({
        item: claimed[0]!,
        settings: prefs,
        rules: [rule],
        templates: store.templates,
        provider_enabled: true,
        client: failing,
      });
      expect(result.action).toBe('failed');
      if (result.action === 'failed') {
        store.updateQueueItem(claimed[0]!.id, {
          status: result.delivery_status === 'dead_letter' ? 'dead_letter' : 'failed',
          delivery_status: result.delivery_status,
          next_attempt_at: store.nowIso(),
          last_error_redacted: result.error,
        });
        store.appendLog(result.log);
      }
    }

    const final = [...store.queue.values()][0]!;
    expect(final.delivery_status).toBe('dead_letter');
    expect(store.logs).toHaveLength(5);
  });

  it('deduplicates provider status callbacks', () => {
    const store = new WhatsAppMemoryStore();
    store.enqueueSold({
      integration_id: 'int1',
      lead_id: null,
      external_lead_id: 'ext-1',
      event_id: 'evt-1',
      affiliate_id: 'aff1',
    });
    const item = [...store.queue.values()][0]!;
    store.updateQueueItem(item.id, {
      provider_message_id: 'msg-9',
      status: 'sent',
      delivery_status: 'accepted',
    });

    const first = store.applyProviderCallback({
      provider_message_id: 'msg-9',
      status_raw: 'delivered',
      provider_event_id: 'cb-1',
    });
    const second = store.applyProviderCallback({
      provider_message_id: 'msg-9',
      status_raw: 'delivered',
      provider_event_id: 'cb-1',
    });
    expect(first.ok && first.action).toBe('applied');
    expect(second.ok && second.action).toBe('duplicate');
    expect(store.queue.get(item.id)?.delivery_status).toBe('delivered');
  });

  it('verifies webhook secrets without leaking comparison', () => {
    const hash = hashWebhookSecret('super-secret-webhook');
    expect(verifyGreenApiWebhookSecret('super-secret-webhook', hash)).toBe(true);
    expect(verifyGreenApiWebhookSecret('wrong', hash)).toBe(false);
    expect(verifyGreenApiWebhookSecret(null, hash)).toBe(false);
  });

  it('extracts GREEN-API webhookUrlToken from Authorization header', async () => {
    const { extractWebhookSecret, buildGreenApiWebhookUrl, buildGreenApiWebhookAuthorizationHeader } =
      await import('./whatsapp-green-api');
    expect(extractWebhookSecret({ authorization: 'raw-webhook-token' })).toBe(
      'raw-webhook-token',
    );
    expect(extractWebhookSecret({ Authorization: 'Bearer raw-webhook-token' })).toBe(
      'raw-webhook-token',
    );
    expect(buildGreenApiWebhookUrl('https://admin.example.com/')).toBe(
      'https://admin.example.com/api/webhooks/green-api',
    );
    expect(buildGreenApiWebhookAuthorizationHeader('tok')).toBe('Authorization: tok');
  });
});
