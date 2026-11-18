/** M06.4 — Notification rules and sold-event eligibility. */

import { effectiveWhatsAppOptIn } from './affiliate-notifications';
import type { AffiliateNotificationSettings } from './affiliate-notifications';

export type NotificationRule = {
  id: string;
  name: string;
  event_type: string;
  enabled: boolean;
  template_id: string;
  /** Empty = all campaigns. */
  campaign_ids: string[];
  require_verified: boolean;
  require_opt_in: boolean;
  created_at: string;
  updated_at: string;
};

export type NotificationRuleWrite = {
  name: string;
  event_type: string;
  enabled: boolean;
  template_id: string;
  campaign_ids: string[];
  require_verified: boolean;
  require_opt_in: boolean;
};

export type RuleValidation =
  | { ok: true; value: NotificationRuleWrite }
  | { ok: false; error: string };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateNotificationRuleWrite(input: unknown): RuleValidation {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Rule payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const name = String(data.name ?? '').trim();
  const event_type = String(data.event_type ?? 'lead.sold').trim() || 'lead.sold';
  const enabled = data.enabled !== false;
  const template_id = String(data.template_id ?? '').trim();
  const require_verified = data.require_verified !== false;
  const require_opt_in = data.require_opt_in !== false;

  let campaign_ids: string[] = [];
  if (Array.isArray(data.campaign_ids)) {
    campaign_ids = data.campaign_ids.map((id) => String(id).trim()).filter(Boolean);
  }

  if (!name || name.length > 120) {
    return { ok: false, error: 'name is required (max 120 chars).' };
  }
  if (!UUID_RE.test(template_id)) {
    return { ok: false, error: 'template_id must be a UUID.' };
  }
  for (const id of campaign_ids) {
    if (!UUID_RE.test(id)) {
      return { ok: false, error: `invalid campaign_id: ${id}` };
    }
  }

  return {
    ok: true,
    value: {
      name,
      event_type,
      enabled,
      template_id,
      campaign_ids,
      require_verified,
      require_opt_in,
    },
  };
}

export type EligibilityInput = {
  event_type: string;
  affiliate_id: string | null;
  campaign_id: string | null;
  settings: AffiliateNotificationSettings | null;
  rules: NotificationRule[];
  provider_enabled: boolean;
};

export type EligibilityResult =
  | { eligible: true; rule: NotificationRule }
  | { eligible: false; reason: string };

/**
 * Only eligible sold (or configured) events create a sendable notification.
 * Enqueue may still record a queue row; worker uses this to skip safely.
 */
export function evaluateNotificationEligibility(
  input: EligibilityInput,
): EligibilityResult {
  if (!input.provider_enabled) {
    return { eligible: false, reason: 'provider_disabled' };
  }
  if (!input.affiliate_id) {
    return { eligible: false, reason: 'missing_affiliate' };
  }
  if (!input.settings) {
    return { eligible: false, reason: 'missing_preferences' };
  }
  if (input.settings.admin_suspended) {
    return { eligible: false, reason: 'admin_suspended' };
  }

  const eventPref = input.settings.event_preferences?.[input.event_type];
  if (eventPref === false) {
    return { eligible: false, reason: 'event_preference_disabled' };
  }

  const matching = input.rules.filter(
    (rule) => rule.enabled && rule.event_type === input.event_type,
  );
  if (matching.length === 0) {
    return { eligible: false, reason: 'no_enabled_rule' };
  }

  for (const rule of matching) {
    if (
      rule.campaign_ids.length > 0 &&
      (!input.campaign_id || !rule.campaign_ids.includes(input.campaign_id))
    ) {
      continue;
    }
    if (rule.require_opt_in && !input.settings.whatsapp_enabled) {
      continue;
    }
    if (rule.require_verified && !effectiveWhatsAppOptIn(input.settings)) {
      continue;
    }
    if (!rule.require_verified && rule.require_opt_in) {
      if (input.settings.admin_suspended || !input.settings.whatsapp_enabled) {
        continue;
      }
    }
    return { eligible: true, rule };
  }

  return { eligible: false, reason: 'no_matching_rule' };
}
