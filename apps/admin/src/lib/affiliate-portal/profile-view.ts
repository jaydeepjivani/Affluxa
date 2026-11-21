import type { AffiliateNotificationSettings, AffiliateProfileView } from '@affluxa/shared';

/**
 * Pure helpers for /portal/profile and /portal/settings (safe for client components).
 * Validation itself stays in @affluxa/shared (validateAffiliateProfileUpdate,
 * validatePasswordChange); these only describe it for the UI.
 */

export const DISPLAY_NAME_MAX = 200;
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export function initialsFor(name: string): string {
  return (
    name
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'P'
  );
}

/** Live checklist under the new-password field; mirrors validatePasswordChange plus the confirm match. */
export function passwordRules(current: string, next: string, confirm: string): Array<{ key: string; label: string; ok: boolean }> {
  return [
    { key: 'length', label: `${PASSWORD_MIN}–${PASSWORD_MAX} characters`, ok: next.length >= PASSWORD_MIN && next.length <= PASSWORD_MAX },
    { key: 'differs', label: 'Different from your current password', ok: next.length > 0 && next !== current },
    { key: 'match', label: 'Both new passwords match', ok: next.length > 0 && next === confirm },
  ];
}

/** Readable text for errors the password service returns; unknown messages pass through. */
export function passwordErrorText(error: string): string {
  if (error.startsWith('PASSWORD_CHANGE_UNAVAILABLE')) {
    return 'Password changes are not available in this environment yet. Use “Forgot your current password?” or ask your account manager.';
  }
  if (error === 'current_password is incorrect.') return 'Your current password is incorrect.';
  if (error === 'PASSWORD_CHANGE_FAILED') return 'The password could not be changed. Try again in a moment.';
  return error;
}

/** Read-only company rows, in the order the profile shows them. */
export function companyRows(company: AffiliateProfileView['company']): Array<{ label: string; value: string }> {
  return [
    { label: 'Company name', value: company.name || '—' },
    { label: 'Legal name', value: company.legal_name || '—' },
    { label: 'Company email', value: company.company_email || '—' },
    { label: 'Address', value: company.company_address || '—' },
    { label: 'Status', value: statusText(company.status) },
  ];
}

export function statusText(status: string | null | undefined): string {
  if (!status) return '—';
  const text = status.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "+31 ••• 5678" — enough to recognise the number without printing it in full. */
export function maskPhone(number: string | null | undefined): string {
  const value = (number ?? '').trim();
  if (!value) return 'Not set';
  const match = value.match(/^(\+\d{2})\d*(\d{4})$/);
  return match ? `${match[1]} ••• ${match[2]}` : value;
}

const EVENT_LABELS: Record<string, string> = {
  'lead.sold': 'Lead sold',
  'lead.payout_updated': 'Payout changed',
  'lead.accepted': 'Lead accepted',
  'lead.rejected': 'Lead rejected',
  'lead.filtered': 'Lead filtered',
};

export function notificationEventLabel(key: string): string {
  return EVENT_LABELS[key] ?? key;
}

export type NotificationSummary = {
  tone: 'ok' | 'warn' | 'bad' | 'off';
  title: string;
  detail: string;
  number: string;
  events: string;
};

/** Effective WhatsApp state for the Settings summary (admin suspension wins, then opt-in, then verification). */
export function notificationSummary(settings: AffiliateNotificationSettings & { effective_opt_in: boolean }): NotificationSummary {
  const enabled = Object.entries(settings.event_preferences ?? {})
    .filter(([, on]) => on)
    .map(([key]) => notificationEventLabel(key));
  const base = {
    number: maskPhone(settings.whatsapp_number),
    events: settings.event_preferences ? enabled.join(', ') || 'None' : 'Default events',
  };
  if (settings.admin_suspended) {
    return { ...base, tone: 'bad', title: 'Off — suspended by Affluxa', detail: 'Your preference is kept, but no WhatsApp messages are sent while notifications are suspended.' };
  }
  if (!settings.whatsapp_enabled) {
    return { ...base, tone: 'off', title: 'Off', detail: 'Turn on WhatsApp alerts on the Notifications page.' };
  }
  if (!settings.effective_opt_in) {
    return { ...base, tone: 'warn', title: 'Waiting for verification', detail: 'Messages start once your number is verified.' };
  }
  return { ...base, tone: 'ok', title: 'On — messages are being delivered', detail: `To ${base.number}.` };
}

/** "EUR (€)"; just the code when the runtime doesn't know it. */
export function currencyLabel(currency: string): string {
  try {
    const symbol = new Intl.NumberFormat('en', { style: 'currency', currency }).formatToParts(0).find((part) => part.type === 'currency')?.value;
    return symbol && symbol !== currency ? `${currency} (${symbol})` : currency;
  } catch {
    return currency;
  }
}
