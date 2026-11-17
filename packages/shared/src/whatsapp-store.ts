/** M06 in-memory WhatsApp runtime store (ADR-019 extension / ADR-032). */

import { randomUUID, createHash } from 'node:crypto';
import type { AffiliateNotificationSettings } from './affiliate-notifications';
import type { NotificationRule } from './whatsapp-rules';
import type { NotificationTemplate, NotificationTemplateVersion } from './whatsapp-templates';
import type {
  DeliveryStatus,
  NotificationLog,
  NotificationQueueItem,
  NotificationStatusHistory,
  QueueStatus,
} from './whatsapp-queue';
import {
  applyDeliveryStatusTransition,
  mapGreenApiWebhookStatus,
  nextAttemptIso,
} from './whatsapp-queue';
import type { WhatsAppConnectionStatus } from './whatsapp-settings';

export type WhatsAppSettingsRecord = {
  id: string;
  instance_id: string;
  api_url: string;
  token_encrypted: string | null;
  token_last4: string | null;
  webhook_secret_hash: string | null;
  connection_status: WhatsAppConnectionStatus;
  last_tested_at: string | null;
  last_error_redacted: string | null;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
};

export class WhatsAppMemoryStore {
  settings: WhatsAppSettingsRecord | null = null;
  preferences = new Map<string, AffiliateNotificationSettings>();
  templates = new Map<string, NotificationTemplate>();
  templateVersions: NotificationTemplateVersion[] = [];
  rules = new Map<string, NotificationRule>();
  queue = new Map<string, NotificationQueueItem>();
  /** Dedupe keys: integration:event_id and integration:external:event_type */
  queueDedupe = new Set<string>();
  logs: NotificationLog[] = [];
  statusHistory: NotificationStatusHistory[] = [];
  clockIso: string | null = null;

  nowIso(): string {
    return this.clockIso ?? new Date().toISOString();
  }

  newId(): string {
    return randomUUID();
  }

  ensureSettings(): WhatsAppSettingsRecord {
    if (this.settings) return this.settings;
    const now = this.nowIso();
    this.settings = {
      id: this.newId(),
      instance_id: '',
      api_url: 'https://api.green-api.com',
      token_encrypted: null,
      token_last4: null,
      webhook_secret_hash: null,
      connection_status: 'unknown',
      last_tested_at: null,
      last_error_redacted: null,
      is_enabled: false,
      created_at: now,
      updated_at: now,
    };
    return this.settings;
  }

  enqueueSold(input: {
    integration_id: string;
    lead_id: string | null;
    external_lead_id: string;
    event_id: string;
    affiliate_id?: string | null;
    campaign_id?: string | null;
  }): 'queued' | 'duplicate' {
    const eventKey = `${input.integration_id}:${input.event_id}`;
    const soldKey = `${input.integration_id}:${input.external_lead_id}:lead.sold`;
    if (this.queueDedupe.has(eventKey) || this.queueDedupe.has(soldKey)) {
      return 'duplicate';
    }
    const now = this.nowIso();
    const item: NotificationQueueItem = {
      id: this.newId(),
      integration_id: input.integration_id,
      lead_id: input.lead_id,
      external_lead_id: input.external_lead_id,
      event_id: input.event_id,
      event_type: 'lead.sold',
      status: 'pending',
      delivery_status: 'queued',
      attempts: 0,
      max_attempts: 5,
      affiliate_id: input.affiliate_id ?? null,
      campaign_id: input.campaign_id ?? null,
      template_id: null,
      rule_id: null,
      phone_redacted: null,
      rendered_body_redacted: null,
      provider_message_id: null,
      next_attempt_at: now,
      locked_at: null,
      last_error_redacted: null,
      payload_redacted: {
        external_lead_id: input.external_lead_id,
        event_id: input.event_id,
        affiliate_id: input.affiliate_id ?? null,
        campaign_id: input.campaign_id ?? null,
      },
      created_at: now,
      updated_at: now,
    };
    this.queue.set(item.id, item);
    this.queueDedupe.add(eventKey);
    this.queueDedupe.add(soldKey);
    return 'queued';
  }

  claimBatch(limit = 10, staleAfterMs = 15 * 60 * 1000): NotificationQueueItem[] {
    const now = this.nowIso();
    const nowMs = Date.parse(now);
    const candidates = [...this.queue.values()]
      .filter((item) => {
        if (item.attempts >= item.max_attempts) return false;
        if (item.status === 'pending' || item.status === 'failed') {
          return Date.parse(item.next_attempt_at) <= nowMs;
        }
        if (item.status === 'processing' && item.locked_at) {
          return nowMs - Date.parse(item.locked_at) >= staleAfterMs;
        }
        return false;
      })
      .sort(
        (a, b) =>
          Date.parse(a.next_attempt_at) - Date.parse(b.next_attempt_at),
      )
      .slice(0, Math.max(1, Math.min(limit, 100)));

    const claimed: NotificationQueueItem[] = [];
    for (const item of candidates) {
      const next: NotificationQueueItem = {
        ...item,
        status: 'processing',
        attempts: item.attempts + 1,
        locked_at: now,
        updated_at: now,
      };
      this.queue.set(item.id, next);
      claimed.push(next);
    }
    return claimed;
  }

  updateQueueItem(
    id: string,
    patch: Partial<NotificationQueueItem>,
  ): NotificationQueueItem | null {
    const current = this.queue.get(id);
    if (!current) return null;
    const next = { ...current, ...patch, updated_at: this.nowIso() };
    this.queue.set(id, next);
    return next;
  }

  appendLog(
    log: Omit<NotificationLog, 'id' | 'created_at'> & {
      id?: string;
      created_at?: string;
    },
  ): NotificationLog {
    const row: NotificationLog = {
      id: log.id ?? this.newId(),
      queue_id: log.queue_id,
      affiliate_id: log.affiliate_id,
      event_type: log.event_type,
      event_id: log.event_id,
      template_id: log.template_id,
      phone_redacted: log.phone_redacted,
      attempt: log.attempt,
      request_redacted: log.request_redacted,
      response_redacted: log.response_redacted,
      outcome: log.outcome,
      error_message: log.error_message,
      created_at: log.created_at ?? this.nowIso(),
    };
    this.logs.push(row);
    return row;
  }

  applyProviderCallback(input: {
    provider_message_id: string;
    status_raw: string;
    provider_event_id?: string | null;
    raw?: unknown;
    occurred_at?: string;
  }):
    | { ok: true; action: 'applied' | 'duplicate' | 'noop'; item: NotificationQueueItem }
    | { ok: false; error: string } {
    const mapped = mapGreenApiWebhookStatus(input.status_raw);
    if (!mapped) {
      return { ok: false, error: 'unknown_status' };
    }

    const item = [...this.queue.values()].find(
      (q) => q.provider_message_id === input.provider_message_id,
    );
    if (!item) {
      return { ok: false, error: 'queue_item_not_found' };
    }

    const providerEventId =
      input.provider_event_id ??
      createHash('sha256')
        .update(
          `${input.provider_message_id}:${input.status_raw}:${input.occurred_at ?? ''}`,
        )
        .digest('hex')
        .slice(0, 32);

    const duplicate = this.statusHistory.some(
      (h) =>
        h.provider_message_id === input.provider_message_id &&
        h.provider_event_id === providerEventId,
    );
    if (duplicate) {
      return { ok: true, action: 'duplicate', item };
    }

    const nextStatus = applyDeliveryStatusTransition(
      item.delivery_status,
      mapped,
    );
    if (nextStatus === item.delivery_status && mapped !== 'failed') {
      this.statusHistory.push({
        id: this.newId(),
        queue_id: item.id,
        provider_message_id: input.provider_message_id,
        from_status: item.delivery_status,
        to_status: nextStatus,
        provider_event_id: providerEventId,
        raw_redacted: input.raw ?? {},
        occurred_at: input.occurred_at ?? this.nowIso(),
        created_at: this.nowIso(),
      });
      return { ok: true, action: 'noop', item };
    }

    const from = item.delivery_status;
    const queueStatus: QueueStatus =
      nextStatus === 'failed'
        ? item.attempts >= item.max_attempts
          ? 'dead_letter'
          : 'failed'
        : nextStatus === 'accepted' ||
            nextStatus === 'sent' ||
            nextStatus === 'delivered' ||
            nextStatus === 'read'
          ? 'sent'
          : item.status;

    const updated = this.updateQueueItem(item.id, {
      delivery_status: nextStatus as DeliveryStatus,
      status: queueStatus,
      last_error_redacted:
        nextStatus === 'failed' ? `provider_${input.status_raw}` : item.last_error_redacted,
      next_attempt_at:
        nextStatus === 'failed' && item.attempts < item.max_attempts
          ? nextAttemptIso(item.attempts)
          : item.next_attempt_at,
    })!;

    this.statusHistory.push({
      id: this.newId(),
      queue_id: item.id,
      provider_message_id: input.provider_message_id,
      from_status: from,
      to_status: nextStatus,
      provider_event_id: providerEventId,
      raw_redacted: input.raw ?? {},
      occurred_at: input.occurred_at ?? this.nowIso(),
      created_at: this.nowIso(),
    });

    return { ok: true, action: 'applied', item: updated };
  }

  searchLogs(filters: {
    affiliate_id?: string;
    phone?: string;
    event_type?: string;
    template_id?: string;
    status?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): NotificationLog[] {
    const limit = Math.min(filters.limit ?? 50, 200);
    return this.logs
      .filter((log) => {
        if (filters.affiliate_id && log.affiliate_id !== filters.affiliate_id) {
          return false;
        }
        if (
          filters.phone &&
          !(log.phone_redacted ?? '').includes(filters.phone.replace(/\D/g, '').slice(-4))
        ) {
          return false;
        }
        if (filters.event_type && log.event_type !== filters.event_type) {
          return false;
        }
        if (filters.template_id && log.template_id !== filters.template_id) {
          return false;
        }
        if (filters.status && log.outcome !== filters.status) {
          return false;
        }
        if (filters.from && log.created_at < filters.from) return false;
        if (filters.to && log.created_at > filters.to) return false;
        return true;
      })
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
      .slice(0, limit);
  }

  seedPreference(settings: AffiliateNotificationSettings): void {
    this.preferences.set(settings.affiliate_id, { ...settings });
  }
}

let singleton: WhatsAppMemoryStore | null = null;

export function getWhatsAppMemoryStore(): WhatsAppMemoryStore {
  if (!singleton) singleton = new WhatsAppMemoryStore();
  return singleton;
}

export function resetWhatsAppMemoryStore(
  store?: WhatsAppMemoryStore,
): WhatsAppMemoryStore {
  singleton = store ?? new WhatsAppMemoryStore();
  return singleton;
}
