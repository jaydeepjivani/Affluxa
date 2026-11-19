import { Button, DateTimePicker, TextField } from '@affluxa/ui';
import type { CampaignRecord } from '@affluxa/shared';

function toLocalInput(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function CampaignForm({
  action,
  campaign,
  submitLabel,
}: {
  action: (formData: FormData) => Promise<void>;
  campaign?: CampaignRecord;
  submitLabel: string;
}) {
  return (
    <form
      action={action}
      style={{ display: 'grid', gap: '0.85rem', maxWidth: '40rem' }}
    >
      {campaign ? <input type="hidden" name="id" value={campaign.id} /> : null}
      <TextField
        label="Campaign name"
        name="name"
        required
        defaultValue={campaign?.name ?? ''}
      />
      <TextField
        label="Vertical"
        name="vertical"
        defaultValue={campaign?.vertical ?? ''}
      />
      <TextField
        label="Category"
        name="category"
        defaultValue={campaign?.category ?? ''}
      />
      <label style={{ display: 'grid', gap: '0.35rem' }}>
        <span>Status</span>
        <select
          name="status"
          defaultValue={campaign?.status ?? 'draft'}
          style={{
            font: 'inherit',
            border: '1px solid var(--affluxa-color-border)',
            borderRadius: 'var(--affluxa-radius)',
            padding: '0.65rem 0.75rem',
          }}
        >
          <option value="draft">Draft</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="archived">Archived</option>
        </select>
      </label>
      <TextField
        label="Payout amount"
        name="payout_amount"
        type="number"
        step="0.01"
        min="0"
        defaultValue={campaign?.payout_amount ?? ''}
      />
      <TextField
        label="Payout currency"
        name="payout_currency"
        defaultValue={campaign?.payout_currency ?? 'USD'}
      />
      <label style={{ display: 'grid', gap: '0.35rem' }}>
        <span>Payout model</span>
        <select
          name="payout_model"
          defaultValue={campaign?.payout_model ?? 'CPL'}
          style={{
            font: 'inherit',
            border: '1px solid var(--affluxa-color-border)',
            borderRadius: 'var(--affluxa-radius)',
            padding: '0.65rem 0.75rem',
          }}
        >
          <option value="CPL">CPL</option>
          <option value="CPA">CPA</option>
          <option value="RevShare">RevShare</option>
          <option value="fixed">fixed</option>
        </select>
      </label>
      <TextField
        label="Daily cap"
        name="daily_cap"
        type="number"
        min="0"
        step="1"
        defaultValue={campaign?.daily_cap ?? ''}
      />
      <TextField
        label="Total cap"
        name="total_cap"
        type="number"
        min="0"
        step="1"
        defaultValue={campaign?.total_cap ?? ''}
      />
      <TextField
        label="Allowed regions (ISO-2, comma-separated)"
        name="allowed_regions"
        defaultValue={(campaign?.allowed_regions ?? []).join(', ')}
        placeholder="US, CA, GB"
      />
      <TextField
        label="External campaign ID"
        name="external_campaign_id"
        defaultValue={campaign?.external_campaign_id ?? ''}
      />
      <DateTimePicker
        label="Starts at"
        name="starts_at"
        defaultValue={toLocalInput(campaign?.starts_at ?? null)}
      />
      <DateTimePicker
        label="Ends at"
        name="ends_at"
        defaultValue={toLocalInput(campaign?.ends_at ?? null)}
      />
      <label style={{ display: 'grid', gap: '0.35rem' }}>
        <span>Availability notes</span>
        <textarea
          name="availability_notes"
          rows={3}
          defaultValue={campaign?.availability_notes ?? ''}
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
