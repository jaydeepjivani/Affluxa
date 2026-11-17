import { beforeEach, describe, expect, it } from 'vitest';
import {
  adminSetAffiliateNotification,
  getWhatsAppSettings,
  handleGreenApiWebhook,
  listNotificationLogs,
  runWhatsAppWorker,
  updateWhatsAppSettings,
  upsertRule,
  upsertTemplate,
} from './whatsapp-service';
import {
  getWhatsAppRuntimeStore,
  resetWhatsAppRuntimeStore,
} from './runtime-store';

describe('whatsapp admin service', () => {
  beforeEach(() => {
    resetWhatsAppRuntimeStore();
  });

  it('stores settings without returning secrets', async () => {
    const updated = await updateWhatsAppSettings(
      {
        instance_id: '1101',
        api_url: 'https://api.green-api.com',
        api_token: 'secret-token-value',
        webhook_secret: 'webhook-secret-value',
        is_enabled: true,
      },
      'actor-1',
    );
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.value.has_token).toBe(true);
    expect(updated.value.token_last4).toBe('alue');
    expect(JSON.stringify(updated.value)).not.toMatch(/secret-token-value/);
    expect(JSON.stringify(updated.value)).not.toMatch(/webhook-secret-value/);

    const loaded = await getWhatsAppSettings();
    expect(loaded.ok && loaded.value.has_webhook_secret).toBe(true);
  });

  it('admin suspension takes precedence and is auditable via preference write', async () => {
    const result = await adminSetAffiliateNotification(
      'aff-1',
      {
        whatsapp_enabled: true,
        whatsapp_number: '+15551234567',
        verification_status: 'verified',
        admin_suspended: true,
        admin_suspension_reason: 'policy',
      },
      'admin-1',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.admin_suspended).toBe(true);
    expect(result.value.admin_suspension_reason).toBe('policy');
  });

  it('processes sold queue asynchronously and redacts logs', async () => {
    await updateWhatsAppSettings(
      {
        instance_id: '1101',
        api_url: 'https://api.green-api.com',
        api_token: 'secret-token-value',
        is_enabled: true,
      },
      'actor-1',
    );
    const template = await upsertTemplate(
      {
        name: 'Sold alert',
        event_type: 'lead.sold',
        body: 'Sold {external_lead_id} for {payout} {currency}',
        status: 'active',
      },
      'actor-1',
    );
    expect(template.ok).toBe(true);
    if (!template.ok) return;

    await upsertRule(
      {
        name: 'Default sold',
        event_type: 'lead.sold',
        enabled: true,
        template_id: template.value.id,
        campaign_ids: [],
        require_verified: true,
        require_opt_in: true,
      },
      'actor-1',
    );

    await adminSetAffiliateNotification(
      'aff-1',
      {
        whatsapp_enabled: true,
        whatsapp_number: '+15551234567',
        verification_status: 'verified',
        admin_suspended: false,
      },
      'actor-1',
    );

    getWhatsAppRuntimeStore().enqueueSold({
      integration_id: 'int-1',
      lead_id: 'lead-1',
      external_lead_id: 'ext-99',
      event_id: 'evt-99',
      affiliate_id: 'aff-1',
      campaign_id: 'camp-1',
    });

    const worker = await runWhatsAppWorker('actor-1', 5, {
      testConnection: async () => ({ ok: true, status: 'connected' }),
      sendText: async () => ({
        ok: true,
        provider_message_id: 'msg-test-1',
        acceptance: 'accepted',
        raw_redacted: { idMessage: 'msg-test-1' },
      }),
    });
    expect(worker.ok).toBe(true);
    if (!worker.ok) return;
    expect(worker.value.processed).toBe(1);
    expect(worker.value.accepted).toBe(1);

    const logs = await listNotificationLogs({ affiliate_id: 'aff-1' });
    expect(logs.ok).toBe(true);
    if (!logs.ok) return;
    expect(logs.value.length).toBeGreaterThan(0);
    expect(JSON.stringify(logs.value)).not.toMatch(/secret-token-value/);
    expect(JSON.stringify(logs.value)).not.toMatch(/\+15551234567/);
  });

  it('rejects unauthenticated webhook callbacks', async () => {
    await updateWhatsAppSettings(
      {
        instance_id: '1101',
        api_url: 'https://api.green-api.com',
        api_token: 'secret-token-value',
        webhook_secret: 'webhook-secret-value',
        is_enabled: true,
      },
      'actor-1',
    );
    const headers = new Headers();
    const denied = await handleGreenApiWebhook(headers, {
      idMessage: 'msg-1',
      status: 'delivered',
    });
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.status).toBe(401);
  });
});
