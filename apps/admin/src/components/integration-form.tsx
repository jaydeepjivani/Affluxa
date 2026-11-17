import { Button } from '@affluxa/ui';

export function IntegrationForm({
  action,
  defaults,
}: {
  action: (formData: FormData) => Promise<void>;
  defaults?: {
    name?: string;
    slug?: string;
    status?: string;
    description?: string;
    rate_limit_per_minute?: number;
    ip_allowlist?: string[];
  };
}) {
  return (
    <form action={action} style={{ display: 'grid', gap: '0.85rem', maxWidth: '36rem' }}>
      <label>
        Name
        <input name="name" required defaultValue={defaults?.name ?? ''} style={{ display: 'block', width: '100%' }} />
      </label>
      <label>
        Slug
        <input
          name="slug"
          required
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          defaultValue={defaults?.slug ?? ''}
          style={{ display: 'block', width: '100%' }}
        />
      </label>
      <label>
        Status
        <select name="status" defaultValue={defaults?.status ?? 'active'} style={{ display: 'block' }}>
          <option value="active">active</option>
          <option value="inactive">inactive</option>
          <option value="suspended">suspended</option>
        </select>
      </label>
      <label>
        Description
        <textarea
          name="description"
          defaultValue={defaults?.description ?? ''}
          rows={3}
          style={{ display: 'block', width: '100%' }}
        />
      </label>
      <label>
        Rate limit / minute
        <input
          name="rate_limit_per_minute"
          type="number"
          min={1}
          max={10000}
          defaultValue={defaults?.rate_limit_per_minute ?? 120}
          style={{ display: 'block' }}
        />
      </label>
      <label>
        IP allowlist (comma-separated, optional)
        <input
          name="ip_allowlist"
          defaultValue={(defaults?.ip_allowlist ?? []).join(', ')}
          placeholder="203.0.113.10"
          style={{ display: 'block', width: '100%' }}
        />
      </label>
      <Button type="submit">Save</Button>
    </form>
  );
}
