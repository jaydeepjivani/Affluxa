import { Button, TextField } from '@affluxa/ui';

export function CampaignParameterProfileForm({
  action,
  campaigns,
  defaultCampaignId = '',
}: {
  action: (formData: FormData) => Promise<void>;
  campaigns: readonly { id: string; name: string }[];
  defaultCampaignId?: string;
}) {
  return (
    <form action={action} className="afx-form-grid" style={{ display: 'grid', gap: '0.75rem', maxWidth: '32rem' }}>
      <label className="afx-field">
        <span className="afx-field-label">Campaign</span>
        <select
          className="afx-input"
          name="campaign_id"
          required
          defaultValue={defaultCampaignId}
        >
          <option value="" disabled>
            Select campaign
          </option>
          {campaigns.map((campaign) => (
            <option key={campaign.id} value={campaign.id}>
              {campaign.name}
            </option>
          ))}
        </select>
      </label>
      <TextField label="Profile name" name="name" required />
      <label className="afx-field">
        <span className="afx-field-label">Status</span>
        <select className="afx-input" name="status" defaultValue="draft">
          <option value="draft">Draft</option>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </select>
      </label>
      <TextField label="Description" name="description" />
      <Button type="submit">Create profile</Button>
    </form>
  );
}
