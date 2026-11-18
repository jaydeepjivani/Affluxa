/** M05.5 — Affiliate WhatsApp preference contracts (full provider flow in M06). */

export const NOTIFICATION_VERIFICATION_STATUSES = [
  'unverified',
  'pending',
  'verified',
] as const;
export type NotificationVerificationStatus =
  (typeof NOTIFICATION_VERIFICATION_STATUSES)[number];

export type AffiliateNotificationSettings = {
  affiliate_id: string;
  whatsapp_enabled: boolean;
  /** E.164-ish phone; validated loosely until M06 verification ships. */
  whatsapp_number: string | null;
  verification_status: NotificationVerificationStatus;
  /** Admin suspension always wins over affiliate preference. */
  admin_suspended: boolean;
  /** Per-event opt-in map (M06.2). */
  event_preferences?: Record<string, boolean>;
  verified_at?: string | null;
  consent_updated_at?: string | null;
  admin_suspension_reason?: string | null;
  updated_at: string;
};

export type AffiliateNotificationDeliverySummary = {
  id: string;
  affiliate_id: string;
  event_type: string;
  outcome: 'queued' | 'sent' | 'delivered' | 'failed' | 'skipped';
  created_at: string;
  /** Never includes lead PII or message body secrets. */
  redacted_preview: string | null;
};

export type AffiliateNotificationSettingsWrite = {
  whatsapp_enabled: boolean;
  whatsapp_number: string | null;
};

export type AffiliateNotificationValidation =
  | { ok: true; value: AffiliateNotificationSettingsWrite }
  | { ok: false; error: string };

const E164_RE = /^\+[1-9]\d{6,14}$/;

export function validateAffiliateNotificationWrite(
  input: unknown,
): AffiliateNotificationValidation {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Notification settings payload must be an object.' };
  }
  const data = input as Record<string, unknown>;
  const whatsapp_enabled = Boolean(data.whatsapp_enabled);
  const rawNumber =
    data.whatsapp_number == null || data.whatsapp_number === ''
      ? null
      : String(data.whatsapp_number).trim();

  if (whatsapp_enabled && !rawNumber) {
    return {
      ok: false,
      error: 'whatsapp_number is required when notifications are enabled.',
    };
  }
  if (rawNumber && !E164_RE.test(rawNumber)) {
    return {
      ok: false,
      error: 'whatsapp_number must be E.164 format (e.g. +15551234567).',
    };
  }

  return {
    ok: true,
    value: {
      whatsapp_enabled,
      whatsapp_number: rawNumber,
    },
  };
}

/**
 * Effective opt-in: affiliate preference AND not admin-suspended.
 * Admin suspension always overrides.
 */
export function effectiveWhatsAppOptIn(
  settings: Pick<
    AffiliateNotificationSettings,
    'whatsapp_enabled' | 'admin_suspended' | 'verification_status'
  >,
): boolean {
  if (settings.admin_suspended) return false;
  if (!settings.whatsapp_enabled) return false;
  return settings.verification_status === 'verified';
}

/** Public view: never expose admin-only suspension reason internals beyond flag. */
export function toAffiliateNotificationView(
  settings: AffiliateNotificationSettings,
): AffiliateNotificationSettings & { effective_opt_in: boolean } {
  return {
    ...settings,
    effective_opt_in: effectiveWhatsAppOptIn(settings),
  };
}
