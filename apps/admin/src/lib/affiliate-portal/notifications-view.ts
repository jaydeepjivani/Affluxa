import {
  effectiveWhatsAppOptIn,
  type AffiliateNotificationDeliverySummary,
  type AffiliateNotificationSettings,
  type NotificationVerificationStatus,
} from '@affluxa/shared';

/** Pure helpers for /portal/notifications (safe for client components). */

/** Same copy as the Expo app (apps/affiliate/src/screens/NotificationsScreen.ts). */
export const NOTIFICATIONS_COPY = {
  title: 'Notifications',
  description: 'WhatsApp preference and limited delivery history. Admin suspension always overrides your opt-in.',
  adminOverrideNote: 'If an administrator suspends notifications, effective delivery stays off even when enabled here.',
} as const;

/**
 * What the affiliate may see of their settings: the suspension flag but never the admin's
 * reason (or anything else admin-only), and the event map is not editable here.
 */
export type PortalNotificationView = {
  whatsapp_enabled: boolean;
  whatsapp_number: string | null;
  verification_status: NotificationVerificationStatus;
  admin_suspended: boolean;
  effective_opt_in: boolean;
  updated_at: string;
};

export function toPortalNotificationView(settings: AffiliateNotificationSettings): PortalNotificationView {
  return {
    whatsapp_enabled: settings.whatsapp_enabled,
    whatsapp_number: settings.whatsapp_number,
    verification_status: settings.verification_status,
    admin_suspended: settings.admin_suspended,
    effective_opt_in: effectiveWhatsAppOptIn(settings),
    updated_at: settings.updated_at,
  };
}

/**
 * FormData → the JSON body PUT /api/affiliate/notifications accepts. The switch posts
 * "true" when on; validateAffiliateNotificationWrite coerces with Boolean(), so a string
 * "false" must never be sent — an unchecked box posts nothing and becomes false here.
 */
export function portalNotificationPayload(formData: FormData) {
  return {
    whatsapp_enabled: formData.get('whatsapp_enabled') === 'true',
    whatsapp_number: String(formData.get('whatsapp_number') ?? '').trim() || null,
  };
}

export type EffectiveStatus = { tone: 'ok' | 'off' | 'warn' | 'bad'; title: string; detail: string };

/**
 * Live effective status for the form state. Verification and suspension come from the
 * saved settings (the affiliate can't change them here); mirrors effectiveWhatsAppOptIn.
 */
export function effectiveStatus(
  input: { whatsapp_enabled: boolean; whatsapp_number: string | null; verification_status: NotificationVerificationStatus; admin_suspended: boolean },
  brand: string,
): EffectiveStatus {
  if (input.admin_suspended) {
    return {
      tone: 'bad',
      title: `Off — suspended by ${brand}`,
      detail: 'Your preference is kept, but no WhatsApp messages are sent while notifications are suspended.',
    };
  }
  if (!input.whatsapp_enabled) {
    return { tone: 'off', title: 'Off', detail: 'Turn on to receive WhatsApp messages.' };
  }
  if (!effectiveWhatsAppOptIn(input)) {
    return { tone: 'warn', title: 'Waiting for verification', detail: 'Messages start once your number is verified.' };
  }
  return {
    tone: 'ok',
    title: 'On — messages are being delivered',
    detail: input.whatsapp_number ? `To ${input.whatsapp_number}.` : 'To your verified number.',
  };
}

export type ChecklistItem = { ok: boolean; title: string; detail: string };

/** "You get messages when" — every item must be true (effectiveWhatsAppOptIn). */
export function deliveryChecklist(
  input: { whatsapp_enabled: boolean; verification_status: NotificationVerificationStatus; admin_suspended: boolean },
  brand: string,
): ChecklistItem[] {
  return [
    { ok: input.whatsapp_enabled, title: 'WhatsApp is on', detail: 'Your switch above' },
    { ok: input.verification_status === 'verified', title: 'Your number is verified', detail: 'Verification status of your saved number' },
    { ok: !input.admin_suspended, title: `${brand} hasn’t paused them`, detail: 'Set by your account manager' },
  ];
}

export const VERIFICATION_LABEL: Record<NotificationVerificationStatus, { text: string; tone: string }> = {
  verified: { text: '✓ Verified', tone: 'tone-active' },
  pending: { text: 'Verification pending', tone: 'tone-draft' },
  unverified: { text: 'Not verified', tone: 'tone-paused' },
};

export function notificationSavedMessage(
  saved: string | undefined,
  view: Pick<PortalNotificationView, 'admin_suspended' | 'whatsapp_enabled' | 'verification_status'> | null,
  brand: string,
): { title: string; detail: string } | null {
  if (!saved) return null;
  if (view?.admin_suspended) {
    return { title: 'Preferences saved.', detail: `Saved — delivery stays off while ${brand} has notifications suspended.` };
  }
  if (view?.whatsapp_enabled && view.verification_status !== 'verified') {
    return { title: 'Preferences saved.', detail: 'Saved — your number needs to be verified before messages start.' };
  }
  return { title: 'Preferences saved.', detail: 'Your notification settings are up to date.' };
}

export const DELIVERY_OUTCOME_LABEL: Record<AffiliateNotificationDeliverySummary['outcome'], string> = {
  queued: 'Queued',
  sent: 'Sent',
  delivered: 'Delivered',
  failed: 'Failed',
  skipped: 'Not sent',
};

const EVENT_LABEL: Record<string, string> = {
  'lead.sold': 'Lead sold',
  'lead.payout_updated': 'Payout changed',
  'lead.accepted': 'Lead accepted',
  'lead.rejected': 'Lead rejected',
  'lead.filtered': 'Lead filtered',
};

export function notificationEventLabel(eventType: string): string {
  return EVENT_LABEL[eventType] ?? eventType;
}

export const DELIVERY_LIMIT = 20;

export type PortalDeliveryRow = {
  id: string;
  event_type: string;
  eventLabel: string;
  outcome: string;
  outcomeLabel: string;
  preview: string | null;
  when: string;
};

/** Newest first, capped; only the summary fields (no lead data — the preview is already redacted). */
export function toPortalDeliveryRows(
  rows: AffiliateNotificationDeliverySummary[],
  formatWhen: (iso: string) => string,
  limit = DELIVERY_LIMIT,
): PortalDeliveryRow[] {
  return [...rows]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, limit)
    .map((row) => ({
      id: row.id,
      event_type: row.event_type,
      eventLabel: notificationEventLabel(row.event_type),
      outcome: row.outcome,
      outcomeLabel: DELIVERY_OUTCOME_LABEL[row.outcome] ?? row.outcome,
      preview: row.redacted_preview,
      when: formatWhen(row.created_at),
    }));
}
