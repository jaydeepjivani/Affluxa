import { Button, TextField } from '@affluxa/ui';
import type { AffiliateAdminRecord } from '@affluxa/shared';

export function AffiliateForm({
  action,
  affiliate,
  submitLabel,
}: {
  action: (formData: FormData) => Promise<void>;
  affiliate?: AffiliateAdminRecord;
  submitLabel: string;
}) {
  return (
    <form
      action={action}
      style={{ display: 'grid', gap: '0.85rem', maxWidth: '36rem' }}
    >
      {affiliate ? <input type="hidden" name="id" value={affiliate.id} /> : null}
      <TextField
        label="Company name"
        name="name"
        required
        defaultValue={affiliate?.name ?? ''}
      />
      <TextField
        label="Legal name"
        name="legal_name"
        defaultValue={affiliate?.legal_name ?? ''}
      />
      <TextField
        label="Company email"
        name="company_email"
        type="email"
        defaultValue={affiliate?.company_email ?? ''}
      />
      <TextField
        label="Company address"
        name="company_address"
        defaultValue={affiliate?.company_address ?? ''}
      />
      <TextField
        label="Primary contact"
        name="primary_contact_name"
        defaultValue={affiliate?.primary_contact_name ?? ''}
      />
      <TextField
        label="External affiliate ID"
        name="external_affiliate_id"
        defaultValue={affiliate?.external_affiliate_id ?? ''}
      />
      <label style={{ display: 'grid', gap: '0.35rem' }}>
        <span>Status</span>
        <select
          name="status"
          defaultValue={affiliate?.status ?? 'active'}
          style={{
            font: 'inherit',
            border: '1px solid var(--affluxa-color-border)',
            borderRadius: 'var(--affluxa-radius)',
            padding: '0.65rem 0.75rem',
          }}
        >
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="inactive">Inactive</option>
        </select>
      </label>
      <label style={{ display: 'grid', gap: '0.35rem' }}>
        <span>Internal notes (admin only)</span>
        <textarea
          name="internal_notes"
          rows={4}
          defaultValue={affiliate?.internal_notes ?? ''}
          style={{
            font: 'inherit',
            border: '1px solid var(--affluxa-color-border)',
            borderRadius: 'var(--affluxa-radius)',
            padding: '0.65rem 0.75rem',
          }}
        />
      </label>
      <Button type="submit">{submitLabel}</Button>
    </form>
  );
}
