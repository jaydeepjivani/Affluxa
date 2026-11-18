/** M06.5/M06.6 — Queue worker helpers, retries, delivery status transitions. */

import { redactForIntegrationLog } from './integration-redaction';
import { maskPhoneForLog } from './whatsapp-settings';
import {
  evaluateNotificationEligibility,
  type NotificationRule,
} from './whatsapp-rules';
import type { AffiliateNotificationSettings } from './affiliate-notifications';
import {
  renderWhatsAppMacros,
  type WhatsAppMacroContext,
} from './whatsapp-macros';
import type { NotificationTemplate } from './whatsapp-templates';

export const QUEUE_STATUSES = [
  'pending',
  'processing',
  'sent',
  'failed',
  'dead_letter',
] as const;
export type QueueStatus = (typeof QUEUE_STATUSES)[number];

export const DELIVERY_STATUSES = [
  'queued',
  'skipped',
  'accepted',
  'sent',
  'delivered',
  'read',
  'failed',
  'dead_letter',
] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export type NotificationQueueItem = {
  id: string;
  integration_id: string;
  lead_id: string | null;
  external_lead_id: string;
  event_id: string;
  event_type: string;
  status: QueueStatus;
  delivery_status: DeliveryStatus;
  attempts: number;
  max_attempts: number;
  affiliate_id: string | null;
  campaign_id: string | null;
  template_id: string | null;
  rule_id: string | null;
  phone_redacted: string | null;
  rendered_body_redacted: string | null;
  provider_message_id: string | null;
  next_attempt_at: string;
  locked_at: string | null;
  last_error_redacted: string | null;
  payload_redacted: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type NotificationLog = {
  id: string;
  queue_id: string | null;
  affiliate_id: string | null;
  event_type: string;
  event_id: string | null;
  template_id: string | null;
  phone_redacted: string | null;
  attempt: number;
  request_redacted: unknown;
  response_redacted: unknown;
  outcome: DeliveryStatus | 'duplicate';
  error_message: string | null;
  created_at: string;
};

export type NotificationStatusHistory = {
  id: string;
  queue_id: string;
  provider_message_id: string | null;
  from_status: string | null;
  to_status: DeliveryStatus;
  provider_event_id: string | null;
  raw_redacted: unknown;
  occurred_at: string;
  created_at: string;
};

/** Exponential backoff in ms: 30s, 2m, 8m, 32m, ... capped at 6h. */
export function computeRetryDelayMs(attempt: number): number {
  const base = 30_000;
  const delay = base * Math.pow(4, Math.max(0, attempt - 1));
  return Math.min(delay, 6 * 60 * 60 * 1000);
}

export function nextAttemptIso(attempt: number, now = new Date()): string {
  return new Date(now.getTime() + computeRetryDelayMs(attempt)).toISOString();
}

const DELIVERY_RANK: Record<DeliveryStatus, number> = {
  queued: 0,
  skipped: 0,
  accepted: 1,
  sent: 2,
  delivered: 3,
  read: 4,
  failed: 0,
  dead_letter: 0,
};

/**
 * Apply provider callback status. Never demotes a stronger status
 * (e.g. delivered -> accepted). API acceptance is not delivery.
 */
export function applyDeliveryStatusTransition(
  current: DeliveryStatus,
  next: DeliveryStatus,
): DeliveryStatus {
  if (next === 'failed' || next === 'dead_letter' || next === 'skipped') {
    return next;
  }
  if (DELIVERY_RANK[next] >= DELIVERY_RANK[current]) {
    return next;
  }
  return current;
}

export function mapGreenApiWebhookStatus(raw: string): DeliveryStatus | null {
  const normalized = String(raw ?? '')
    .trim()
    .toLowerCase();
  switch (normalized) {
    case 'accepted':
    case 'api_accepted':
      return 'accepted';
    case 'sent':
    case 'outbound':
      return 'sent';
    case 'delivered':
      return 'delivered';
    case 'read':
    case 'viewed':
      return 'read';
    case 'failed':
    case 'error':
    case 'undelivered':
    case 'noaccount':
    case 'notingroup':
    case 'suspended':
    case 'banned':
    case 'canceled':
    case 'cancelled':
      return 'failed';
    default:
      return null;
  }
}

export type GreenApiSendResult =
  | {
      ok: true;
      provider_message_id: string;
      /** Provider accepted the API request — not proof of delivery. */
      acceptance: 'accepted';
      raw_redacted: unknown;
    }
  | { ok: false; error: string; retryable: boolean; raw_redacted: unknown };

export type GreenApiClient = {
  testConnection(): Promise<
    | { ok: true; status: 'connected' }
    | { ok: false; status: 'error' | 'disconnected'; error: string }
  >;
  sendText(input: {
    phoneE164: string;
    message: string;
  }): Promise<GreenApiSendResult>;
};

export type ProcessQueueContext = {
  item: NotificationQueueItem;
  settings: AffiliateNotificationSettings | null;
  rules: NotificationRule[];
  templates: Map<string, NotificationTemplate>;
  provider_enabled: boolean;
  affiliate_name?: string | null;
  payout?: number | null;
  currency?: string | null;
  event_occurred_at?: string | null;
  client: GreenApiClient;
  now?: Date;
};

export type ProcessQueueResult =
  | {
      action: 'skipped';
      reason: string;
      delivery_status: 'skipped';
      log: Omit<NotificationLog, 'id' | 'created_at'>;
    }
  | {
      action: 'accepted';
      provider_message_id: string;
      delivery_status: 'accepted';
      phone_redacted: string;
      rendered_body_redacted: string;
      log: Omit<NotificationLog, 'id' | 'created_at'>;
    }
  | {
      action: 'failed';
      retryable: boolean;
      delivery_status: 'failed' | 'dead_letter';
      next_attempt_at: string | null;
      error: string;
      log: Omit<NotificationLog, 'id' | 'created_at'>;
    };

function redactBody(body: string): string {
  if (body.length <= 80) return body;
  return `${body.slice(0, 80)}…`;
}

export async function processNotificationQueueItem(
  ctx: ProcessQueueContext,
): Promise<ProcessQueueResult> {
  const now = ctx.now ?? new Date();
  const eligibility = evaluateNotificationEligibility({
    event_type: ctx.item.event_type,
    affiliate_id: ctx.item.affiliate_id,
    campaign_id: ctx.item.campaign_id,
    settings: ctx.settings,
    rules: ctx.rules,
    provider_enabled: ctx.provider_enabled,
  });

  if (!eligibility.eligible) {
    return {
      action: 'skipped',
      reason: eligibility.reason,
      delivery_status: 'skipped',
      log: {
        queue_id: ctx.item.id,
        affiliate_id: ctx.item.affiliate_id,
        event_type: ctx.item.event_type,
        event_id: ctx.item.event_id,
        template_id: null,
        phone_redacted: null,
        attempt: ctx.item.attempts,
        request_redacted: {},
        response_redacted: { reason: eligibility.reason },
        outcome: 'skipped',
        error_message: eligibility.reason,
      },
    };
  }

  const template = ctx.templates.get(eligibility.rule.template_id);
  if (!template || template.status !== 'active') {
    return {
      action: 'skipped',
      reason: 'template_inactive',
      delivery_status: 'skipped',
      log: {
        queue_id: ctx.item.id,
        affiliate_id: ctx.item.affiliate_id,
        event_type: ctx.item.event_type,
        event_id: ctx.item.event_id,
        template_id: eligibility.rule.template_id,
        phone_redacted: null,
        attempt: ctx.item.attempts,
        request_redacted: {},
        response_redacted: { reason: 'template_inactive' },
        outcome: 'skipped',
        error_message: 'template_inactive',
      },
    };
  }

  const phone = ctx.settings?.whatsapp_number ?? null;
  if (!phone) {
    return {
      action: 'skipped',
      reason: 'missing_phone',
      delivery_status: 'skipped',
      log: {
        queue_id: ctx.item.id,
        affiliate_id: ctx.item.affiliate_id,
        event_type: ctx.item.event_type,
        event_id: ctx.item.event_id,
        template_id: template.id,
        phone_redacted: null,
        attempt: ctx.item.attempts,
        request_redacted: {},
        response_redacted: { reason: 'missing_phone' },
        outcome: 'skipped',
        error_message: 'missing_phone',
      },
    };
  }

  const macroContext: WhatsAppMacroContext = {
    affiliate_id: ctx.item.affiliate_id,
    affiliate_name: ctx.affiliate_name ?? null,
    campaign_id: ctx.item.campaign_id,
    external_lead_id: ctx.item.external_lead_id,
    event_id: ctx.item.event_id,
    payout: ctx.payout ?? null,
    currency: ctx.currency ?? null,
    timestamp: ctx.event_occurred_at ?? now.toISOString(),
  };

  const rendered = renderWhatsAppMacros(template.body, macroContext);
  if (!rendered.ok) {
    return {
      action: 'failed',
      retryable: false,
      delivery_status: 'dead_letter',
      next_attempt_at: null,
      error: rendered.error,
      log: {
        queue_id: ctx.item.id,
        affiliate_id: ctx.item.affiliate_id,
        event_type: ctx.item.event_type,
        event_id: ctx.item.event_id,
        template_id: template.id,
        phone_redacted: maskPhoneForLog(phone),
        attempt: ctx.item.attempts,
        request_redacted: {},
        response_redacted: { error: rendered.error },
        outcome: 'dead_letter',
        error_message: rendered.error,
      },
    };
  }

  const send = await ctx.client.sendText({
    phoneE164: phone,
    message: rendered.value,
  });

  const phone_redacted = maskPhoneForLog(phone);
  const request_redacted = redactForIntegrationLog({
    phone: phone_redacted,
    message_preview: redactBody(rendered.value),
  });

  if (send.ok) {
    return {
      action: 'accepted',
      provider_message_id: send.provider_message_id,
      delivery_status: 'accepted',
      phone_redacted: phone_redacted!,
      rendered_body_redacted: redactBody(rendered.value),
      log: {
        queue_id: ctx.item.id,
        affiliate_id: ctx.item.affiliate_id,
        event_type: ctx.item.event_type,
        event_id: ctx.item.event_id,
        template_id: template.id,
        phone_redacted,
        attempt: ctx.item.attempts,
        request_redacted,
        response_redacted: send.raw_redacted,
        outcome: 'accepted',
        error_message: null,
      },
    };
  }

  const exhausted = ctx.item.attempts >= ctx.item.max_attempts || !send.retryable;
  return {
    action: 'failed',
    retryable: send.retryable && !exhausted,
    delivery_status: exhausted ? 'dead_letter' : 'failed',
    next_attempt_at: exhausted ? null : nextAttemptIso(ctx.item.attempts, now),
    error: send.error,
    log: {
      queue_id: ctx.item.id,
      affiliate_id: ctx.item.affiliate_id,
      event_type: ctx.item.event_type,
      event_id: ctx.item.event_id,
      template_id: template.id,
      phone_redacted,
      attempt: ctx.item.attempts,
      request_redacted,
      response_redacted: send.raw_redacted,
      outcome: exhausted ? 'dead_letter' : 'failed',
      error_message: send.error,
    },
  };
}
