import { Button, TextField } from '@affluxa/ui';
import { POSTBACK_EVENTS } from '@affluxa/shared';

export function PostbackDispatchForm({
  action,
  configs,
}: {
  action: (formData: FormData) => Promise<void>;
  configs: readonly { id: string; name: string }[];
}) {
  return (
    <form
      action={action}
      style={{ display: 'grid', gap: '0.75rem', maxWidth: '40rem' }}
    >
      <label className="afx-field">
        <span className="afx-field-label">Postback config</span>
        <select className="afx-input" name="postback_config_id" required>
          {configs.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
        </select>
      </label>
      <label className="afx-field">
        <span className="afx-field-label">Event type</span>
        <select className="afx-input" name="event_type" defaultValue="lead.sold">
          {POSTBACK_EVENTS.map((event) => (
            <option key={event} value={event}>
              {event}
            </option>
          ))}
        </select>
      </label>
      <TextField label="Event ID" name="event_id" required />
      <TextField label="External lead ID" name="external_lead_id" />
      <TextField label="Click ID" name="click_id" />
      <TextField label="Payout" name="payout" />
      <TextField label="Currency" name="currency" />
      <Button type="submit">Dispatch</Button>
    </form>
  );
}
