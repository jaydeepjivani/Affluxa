import { describe, expect, it } from 'vitest';
import { companyRows, currencyLabel, initialsFor, maskPhone, notificationSummary, passwordErrorText, passwordRules } from './profile-view';

const base = {
  affiliate_id: 'a',
  whatsapp_enabled: true,
  whatsapp_number: '+31612345678',
  verification_status: 'verified' as const,
  admin_suspended: false,
  updated_at: '2026-11-19T09:00:00.000Z',
  effective_opt_in: true,
};

describe('profile-view', () => {
  it('makes initials', () => {
    expect(initialsFor('Sam de Vries')).toBe('SD');
    expect(initialsFor('sam@example.com')).toBe('SE');
    expect(initialsFor('')).toBe('P');
  });

  it('checks password rules like validatePasswordChange plus the confirmation', () => {
    expect(passwordRules('old', 'short', 'short').map((r) => r.ok)).toEqual([false, true, true]);
    expect(passwordRules('same-password', 'same-password', 'x').map((r) => r.ok)).toEqual([true, false, false]);
    expect(passwordRules('old', 'a-long-new-pass', 'a-long-new-pass').every((r) => r.ok)).toBe(true);
  });

  it('maps password service errors to readable text', () => {
    expect(passwordErrorText('PASSWORD_CHANGE_UNAVAILABLE: Supabase Auth is not configured in this environment.')).toContain('not available');
    expect(passwordErrorText('current_password is incorrect.')).toBe('Your current password is incorrect.');
    expect(passwordErrorText('new_password must be at least 10 characters.')).toBe('new_password must be at least 10 characters.');
  });

  it('lists read-only company rows', () => {
    const rows = companyRows({ id: 'c', name: 'N', legal_name: null, company_email: 'f@n.com', company_address: null, status: 'active' });
    expect(rows.map((r) => r.label)).toEqual(['Company name', 'Legal name', 'Company email', 'Address', 'Status']);
    expect(rows[1].value).toBe('—');
    expect(rows[4].value).toBe('Active');
  });

  it('masks numbers and labels currencies', () => {
    expect(maskPhone('+31612345678')).toBe('+31 ••• 5678');
    expect(maskPhone(null)).toBe('Not set');
    expect(currencyLabel('EUR')).toBe('EUR (€)');
    expect(currencyLabel('CHF')).toBe('CHF');
  });

  it('summarises the effective WhatsApp state (suspension wins)', () => {
    expect(notificationSummary(base).tone).toBe('ok');
    expect(notificationSummary({ ...base, admin_suspended: true, effective_opt_in: false }).title).toBe('Off — suspended by Affluxa');
    expect(notificationSummary({ ...base, whatsapp_enabled: false, effective_opt_in: false }).title).toBe('Off');
    expect(notificationSummary({ ...base, verification_status: 'pending', effective_opt_in: false }).title).toBe('Waiting for verification');
    expect(notificationSummary({ ...base, event_preferences: { 'lead.sold': true, 'lead.accepted': false } }).events).toBe('Lead sold');
    expect(notificationSummary({ ...base, event_preferences: {} }).events).toBe('None');
  });
});
