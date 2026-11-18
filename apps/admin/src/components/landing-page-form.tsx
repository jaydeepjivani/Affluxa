import { Button, TextField } from '@affluxa/ui';
import type { CampaignRecord, LandingPageRecord } from '@affluxa/shared';
import { UrlMacroHints } from '@/components/url-macro-hints';

export function LandingPageForm({
  action,
  landingPage,
  campaigns,
  submitLabel,
}: {
  action: (formData: FormData) => Promise<void>;
  landingPage?: LandingPageRecord;
  campaigns: CampaignRecord[];
  submitLabel: string;
}) {
  return (
    <form
      action={action}
      style={{ display: 'grid', gap: '0.85rem', maxWidth: '40rem' }}
    >
      {landingPage ? (
        <input type="hidden" name="id" value={landingPage.id} />
      ) : null}
      <label style={{ display: 'grid', gap: '0.35rem' }}>
        <span>Campaign</span>
        <select
          name="campaign_id"
          required
          defaultValue={landingPage?.campaign_id ?? ''}
          style={{
            font: 'inherit',
            border: '1px solid var(--affluxa-color-border)',
            borderRadius: 'var(--affluxa-radius)',
            padding: '0.65rem 0.75rem',
          }}
        >
          <option value="" disabled>
            Select campaign
          </option>
          {campaigns.map((campaign) => (
            <option key={campaign.id} value={campaign.id}>
              {campaign.name} ({campaign.status})
            </option>
          ))}
        </select>
      </label>
      <TextField
        label="Label"
        name="label"
        required
        defaultValue={landingPage?.label ?? ''}
      />
      <TextField
        label="Destination URL (https only)"
        name="destination_url"
        required
        defaultValue={landingPage?.destination_url ?? ''}
        placeholder="https://offers.example.com/path?aff={affiliate_id}&clk={click_id}"
      />
      <UrlMacroHints kind="rotator" targetInputName="destination_url" />
      <label style={{ display: 'grid', gap: '0.35rem' }}>
        <span>Status</span>
        <select
          name="status"
          defaultValue={landingPage?.status ?? 'draft'}
          style={{
            font: 'inherit',
            border: '1px solid var(--affluxa-color-border)',
            borderRadius: 'var(--affluxa-radius)',
            padding: '0.65rem 0.75rem',
          }}
        >
          <option value="draft">Draft</option>
          <option value="approved">Approved</option>
          <option value="disabled">Disabled</option>
          <option value="unhealthy">Unhealthy</option>
        </select>
      </label>
      <TextField
        label="Labels (comma-separated)"
        name="labels"
        defaultValue={(landingPage?.labels ?? []).join(', ')}
      />
      <label style={{ display: 'grid', gap: '0.35rem' }}>
        <span>Health status</span>
        <select
          name="health_status"
          defaultValue={landingPage?.health_status ?? 'unknown'}
          style={{
            font: 'inherit',
            border: '1px solid var(--affluxa-color-border)',
            borderRadius: 'var(--affluxa-radius)',
            padding: '0.65rem 0.75rem',
          }}
        >
          <option value="unknown">Unknown</option>
          <option value="healthy">Healthy</option>
          <option value="degraded">Degraded</option>
          <option value="down">Down</option>
        </select>
      </label>
      <TextField
        label="Health checked at (ISO optional)"
        name="health_checked_at"
        defaultValue={landingPage?.health_checked_at ?? ''}
      />
      <label style={{ display: 'grid', gap: '0.35rem' }}>
        <span>Health notes</span>
        <textarea
          name="health_notes"
          rows={3}
          defaultValue={landingPage?.health_notes ?? ''}
          style={{
            font: 'inherit',
            border: '1px solid var(--affluxa-color-border)',
            borderRadius: 'var(--affluxa-radius)',
            padding: '0.65rem 0.75rem',
          }}
        />
      </label>
      <TextField
        label="External landing page ID"
        name="external_landing_page_id"
        defaultValue={landingPage?.external_landing_page_id ?? ''}
      />
      <Button type="submit">{submitLabel}</Button>
    </form>
  );
}
