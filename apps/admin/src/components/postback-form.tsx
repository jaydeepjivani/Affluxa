import { Button, TextField } from '@affluxa/ui';
import { POSTBACK_MACROS } from '@affluxa/shared';

export function PostbackForm({
  action,
}: {
  action: (formData: FormData) => Promise<void>;
}) {
  return (
    <form
      action={action}
      style={{ display: 'grid', gap: '0.75rem', maxWidth: '40rem' }}
    >
      <p style={{ margin: 0, color: 'var(--ink-muted)' }}>
        Allowed macros: {POSTBACK_MACROS.join(' ')}
      </p>
      <TextField label="Name" name="name" required />
      <TextField label="Affiliate ID (UUID)" name="affiliate_id" required />
      <TextField label="Campaign ID (optional UUID)" name="campaign_id" />
      <TextField
        label="URL template (https)"
        name="url_template"
        required
        placeholder="https://tracker.example/pb?click={click_id}"
      />
      <label className="afx-field">
        <span className="afx-field-label">Fire on (comma-separated)</span>
        <input className="afx-input" name="fire_on" defaultValue="lead.sold" />
      </label>
      <label className="afx-field">
        <span className="afx-field-label">Method</span>
        <select className="afx-input" name="http_method" defaultValue="GET">
          <option value="GET">GET</option>
          <option value="POST">POST</option>
        </select>
      </label>
      <label className="afx-field">
        <span className="afx-field-label">Status</span>
        <select className="afx-input" name="status" defaultValue="active">
          <option value="active">active</option>
          <option value="disabled">disabled</option>
        </select>
      </label>
      <TextField label="Secret header name (optional)" name="secret_header_name" />
      <TextField
        label="Secret value (shown only on write)"
        name="secret_value"
        type="password"
      />
      <Button type="submit">Save postback</Button>
    </form>
  );
}
