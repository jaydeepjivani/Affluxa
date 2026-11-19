import { Button, TextField } from '@affluxa/ui';
import { UrlMacroHints } from '@/components/url-macro-hints';

export function TrackingLinkForm({
  action,
}: {
  action: (formData: FormData) => Promise<void>;
}) {
  return (
    <form
      action={action}
      style={{ display: 'grid', gap: '0.75rem', maxWidth: '40rem' }}
    >
      <TextField
        label="Base URL (https)"
        name="base_url"
        required
        placeholder="https://go.example.com/offer?sub={sub1}"
      />
      <UrlMacroHints kind="tracking" targetInputName="base_url" />
      <TextField label="Affiliate ID (UUID)" name="affiliate_id" required />
      <TextField label="Campaign ID (UUID)" name="campaign_id" required />
      <TextField label="Sub1" name="sub1" />
      <TextField label="Sub2" name="sub2" />
      <TextField label="Sub3" name="sub3" />
      <TextField label="Sub4" name="sub4" />
      <TextField label="Sub5" name="sub5" />
      <TextField label="Source" name="source" />
      <Button type="submit">Generate link</Button>
    </form>
  );
}
