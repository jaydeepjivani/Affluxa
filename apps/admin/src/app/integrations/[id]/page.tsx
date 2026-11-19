import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AdminShell,
  Button,
  DataTable,
  EmptyState,
  PageHeader,
} from '@affluxa/ui';
import { requirePermission } from '@/lib/auth/authorize';
import {
  createIntegrationKey,
  getIntegration,
  getMappingConfig,
  listIntegrationKeys,
  listRequestLogs,
  revokeIntegrationKey,
  rotateIntegrationKey,
  upsertFieldMapping,
  upsertStatusMapping,
} from '@/lib/integration/admin-service';
import {
  consumeOneTimeSecret,
  stashOneTimeSecret,
} from '@/lib/integration/one-time-secret';

type Params = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

async function issueKeyAction(formData: FormData) {
  'use server';
  const profile = await requirePermission('integrations.manage');
  const integrationId = String(formData.get('integration_id') ?? '');
  const label = String(formData.get('label') ?? 'default');
  const result = await createIntegrationKey(integrationId, label, profile.id);
  if (!result.ok) {
    redirect(`/integrations/${integrationId}?error=${encodeURIComponent(result.error)}`);
  }
  const token = stashOneTimeSecret(result.value.secret, result.value.key_id);
  redirect(`/integrations/${integrationId}?issued=${encodeURIComponent(token)}`);
}

async function revokeKeyAction(formData: FormData) {
  'use server';
  const profile = await requirePermission('integrations.manage');
  const integrationId = String(formData.get('integration_id') ?? '');
  const keyId = String(formData.get('key_row_id') ?? '');
  await revokeIntegrationKey(integrationId, keyId, profile.id);
  redirect(`/integrations/${integrationId}?revoked=1`);
}

async function rotateKeyAction(formData: FormData) {
  'use server';
  const profile = await requirePermission('integrations.manage');
  const integrationId = String(formData.get('integration_id') ?? '');
  const keyId = String(formData.get('key_row_id') ?? '');
  const result = await rotateIntegrationKey(integrationId, keyId, profile.id);
  if (!result.ok) {
    redirect(`/integrations/${integrationId}?error=${encodeURIComponent(result.error)}`);
  }
  const token = stashOneTimeSecret(result.value.secret, result.value.key_id);
  redirect(`/integrations/${integrationId}?issued=${encodeURIComponent(token)}`);
}

async function mappingAction(formData: FormData) {
  'use server';
  const profile = await requirePermission('integrations.manage');
  const integrationId = String(formData.get('integration_id') ?? '');
  const kind = String(formData.get('kind') ?? 'field');
  if (kind === 'status') {
    const result = await upsertStatusMapping(
      integrationId,
      {
        source_status: formData.get('source_status'),
        target_status: formData.get('target_status'),
      },
      profile.id,
    );
    if (!result.ok) {
      redirect(`/integrations/${integrationId}?error=${encodeURIComponent(result.error)}`);
    }
  } else {
    const result = await upsertFieldMapping(
      integrationId,
      {
        source_path: formData.get('source_path'),
        target_path: formData.get('target_path'),
        value_type: formData.get('value_type') ?? 'string',
        required: formData.get('required') === 'on',
        default_value: formData.get('default_value'),
      },
      profile.id,
    );
    if (!result.ok) {
      redirect(`/integrations/${integrationId}?error=${encodeURIComponent(result.error)}`);
    }
  }
  redirect(`/integrations/${integrationId}?mapped=1`);
}

export default async function IntegrationDetailPage({ params, searchParams }: Params) {
  try {
    await requirePermission('integrations.manage');
  } catch {
    redirect('/login');
  }

  const { id } = await params;
  const query = await searchParams;
  const issued = consumeOneTimeSecret(query.issued);
  const integration = await getIntegration(id);
  if (!integration.ok) {
    redirect('/integrations');
  }
  const keys = await listIntegrationKeys(id);
  const mappings = await getMappingConfig(id);
  const logs = await listRequestLogs({ integrationId: id, limit: 25 });
  const keyRows = keys.ok ? keys.value : [];
  const logRows = logs.ok ? logs.value : [];

  return (
    <AdminShell>
      <PageHeader
        title={integration.value.name}
        description={`Slug ${integration.value.slug} · ${integration.value.status}`}
        actions={
          <>
            <Link href="/integrations/webhook">
              <Button type="button" variant="secondary">
                CI4 webhook API
              </Button>
            </Link>{' '}
            <Link href="/integrations">
              <Button type="button">Back</Button>
            </Link>
          </>
        }
      />

      {query.error ? (
        <p role="alert" style={{ color: '#8b1e1e' }}>
          {query.error}
        </p>
      ) : null}

      {issued ? (
        <div
          role="status"
          style={{
            marginBottom: '1rem',
            padding: '1rem',
            border: '1px solid #8b1e1e',
            background: '#fff6f4',
          }}
        >
          <strong>Copy this secret now — it will not be shown again.</strong>
          <p>
            Key ID: <code>{issued.keyId}</code>
          </p>
          <p>
            Secret: <code>{issued.secret}</code>
          </p>
        </div>
      ) : null}

      <section style={{ marginBottom: '2rem' }}>
        <h2>Credentials</h2>
        <form action={issueKeyAction} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
          <input type="hidden" name="integration_id" value={id} />
          <input name="label" placeholder="Key label" defaultValue="primary" />
          <Button type="submit">Issue key</Button>
        </form>
        {keyRows.length === 0 ? (
          <EmptyState title="No keys" detail="Issue an HMAC key for CI4." />
        ) : (
          <DataTable caption="API keys" headers={['Key ID', 'Label', 'Status', 'Created', '']}>
            {keyRows.map((key) => (
              <tr key={key.id}>
                <td style={{ padding: '0.5rem' }}>{key.key_id}</td>
                <td style={{ padding: '0.5rem' }}>{key.label}</td>
                <td style={{ padding: '0.5rem' }}>{key.status}</td>
                <td style={{ padding: '0.5rem' }}>{key.created_at}</td>
                <td style={{ padding: '0.5rem', display: 'flex', gap: '0.35rem' }}>
                  {key.status === 'active' ? (
                    <>
                      <form action={rotateKeyAction}>
                        <input type="hidden" name="integration_id" value={id} />
                        <input type="hidden" name="key_row_id" value={key.id} />
                        <Button type="submit">Rotate</Button>
                      </form>
                      <form action={revokeKeyAction}>
                        <input type="hidden" name="integration_id" value={id} />
                        <input type="hidden" name="key_row_id" value={key.id} />
                        <Button type="submit">Revoke</Button>
                      </form>
                    </>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>

      <section style={{ marginBottom: '2rem' }}>
        <h2>Field mapping</h2>
        <form action={mappingAction} style={{ display: 'grid', gap: '0.5rem', maxWidth: '40rem' }}>
          <input type="hidden" name="integration_id" value={id} />
          <input type="hidden" name="kind" value="field" />
          <input name="source_path" placeholder="source_path e.g. lead.status" required />
          <input name="target_path" placeholder="target_path e.g. status" required />
          <select name="value_type" defaultValue="string">
            <option value="string">string</option>
            <option value="number">number</option>
            <option value="boolean">boolean</option>
            <option value="datetime">datetime</option>
            <option value="json">json</option>
          </select>
          <label>
            <input type="checkbox" name="required" /> Required
          </label>
          <input name="default_value" placeholder="default (optional)" />
          <Button type="submit">Save field mapping</Button>
        </form>
        <form
          action={mappingAction}
          style={{ display: 'grid', gap: '0.5rem', maxWidth: '40rem', marginTop: '1rem' }}
        >
          <input type="hidden" name="integration_id" value={id} />
          <input type="hidden" name="kind" value="status" />
          <input name="source_status" placeholder="source_status e.g. approved" required />
          <select name="target_status" defaultValue="accepted">
            <option value="created">created</option>
            <option value="accepted">accepted</option>
            <option value="filtered">filtered</option>
            <option value="sold">sold</option>
            <option value="rejected">rejected</option>
            <option value="corrected">corrected</option>
          </select>
          <Button type="submit">Save status mapping</Button>
        </form>
        {mappings.ok ? (
          <pre style={{ marginTop: '1rem', overflow: 'auto', fontSize: '0.85rem' }}>
            {JSON.stringify(mappings.value, null, 2)}
          </pre>
        ) : null}
      </section>

      <section>
        <h2>Request logs</h2>
        {logRows.length === 0 ? (
          <EmptyState title="No logs" detail="Inbound authenticated requests appear here." />
        ) : (
          <DataTable
            caption="Integration request logs"
            headers={['Received', 'Request ID', 'Method', 'Path', 'Status', 'Outcome']}
          >
            {logRows.map((log) => (
              <tr key={log.id}>
                <td style={{ padding: '0.5rem' }}>{log.received_at}</td>
                <td style={{ padding: '0.5rem' }}>{log.request_id}</td>
                <td style={{ padding: '0.5rem' }}>{log.method}</td>
                <td style={{ padding: '0.5rem' }}>{log.path}</td>
                <td style={{ padding: '0.5rem' }}>{log.status_code}</td>
                <td style={{ padding: '0.5rem' }}>{log.outcome}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>
    </AdminShell>
  );
}
