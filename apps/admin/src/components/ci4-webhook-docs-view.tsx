import {
  Badge,
  Card,
  DataTable,
  KeyValueList,
} from '@affluxa/ui';
import type { CSSProperties } from 'react';
import {
  buildCi4BearerPhpSnippet,
  buildCi4PhpSnippet,
  CI4_AUTH_HEADERS,
  CI4_AUTH_HEADERS_V2,
  CI4_LEAD_EVENT_PAYLOAD_EXAMPLE,
  CI4_LEAD_PAYLOAD_FIELDS,
  CI4_LEAD_SYNC_PAYLOAD_EXAMPLE,
  CI4_WEBHOOK_ENDPOINTS,
  ci4WebhookV2BaseFromV1,
} from '@/lib/integration/ci4-webhook-docs';

const codeBlockStyle: CSSProperties = {
  display: 'block',
  overflowX: 'auto',
  padding: '1rem',
  margin: '0.75rem 0 0',
  borderRadius: '0.5rem',
  background: '#1c1917',
  color: '#fafaf9',
  fontSize: '0.85rem',
  lineHeight: 1.45,
  whiteSpace: 'pre',
};

export function Ci4WebhookDocsView({ webhookBaseUrl }: { webhookBaseUrl: string }) {
  const primaryUrl = `${webhookBaseUrl}/leads`;
  const webhookV2BaseUrl = ci4WebhookV2BaseFromV1(webhookBaseUrl);
  const phpSnippet = buildCi4PhpSnippet(webhookBaseUrl);
  const phpSnippetV2 = buildCi4BearerPhpSnippet(webhookV2BaseUrl);

  return (
    <div data-testid="ci4-webhook-docs">
      <Card
        className="afx-section"
        title="Webhook URL"
        description="Point your CI4 outbox worker at the primary lead sync endpoint. Issue a key under Integrations first."
      >
        <KeyValueList
          items={[
            {
              label: 'Base URL',
              value: <code>{webhookBaseUrl}</code>,
            },
            {
              label: 'Primary webhook (POST)',
              value: <code>{primaryUrl}</code>,
            },
            {
              label: 'Auth',
              value: (
                <span>
                  HMAC-SHA256 headers — not session cookies.{' '}
                  <Badge tone="coral" dot>
                    server-to-server
                  </Badge>
                </span>
              ),
            },
          ]}
        />
        <p style={{ marginTop: '1rem', opacity: 0.8 }}>
          Prefer <code>AFFLUXA_PUBLIC_APP_URL</code> (https public origin) in production so CI4
          hits a reachable host. Local fallback uses <code>NEXT_PUBLIC_APP_URL</code>.
        </p>
      </Card>

      <Card
        className="afx-section"
        title="Endpoints"
        description="All paths are under the base URL above and require the same auth headers."
      >
        <DataTable caption="Integration endpoints" headers={['Method', 'Path', 'Body', 'Purpose']}>
          {CI4_WEBHOOK_ENDPOINTS.map((endpoint) => (
            <tr key={`${endpoint.method}:${endpoint.path}`}>
              <td>
                <code>{endpoint.method}</code>
              </td>
              <td>
                <code>{endpoint.path}</code>
              </td>
              <td>{endpoint.bodyRequired ? 'JSON' : '—'}</td>
              <td>{endpoint.summary}</td>
            </tr>
          ))}
        </DataTable>
      </Card>

      <Card
        className="afx-section"
        title="Header authentication"
        description="Signing string: timestamp.requestId.rawBody — then hex HMAC-SHA256 with the integration secret."
      >
        <DataTable
          caption="Required request headers"
          headers={['Header', 'Required', 'Example', 'Notes']}
        >
          {CI4_AUTH_HEADERS.map((header) => (
            <tr key={header.name}>
              <td>
                <code>{header.name}</code>
              </td>
              <td>{header.required ? 'Yes' : 'Optional'}</td>
              <td>
                <code>{header.example}</code>
              </td>
              <td>{header.description}</td>
            </tr>
          ))}
        </DataTable>
        <pre style={codeBlockStyle} tabIndex={0}>
          {`X-Integration-Key: ik_…
X-Request-Timestamp: 1732012800
X-Request-Id: outbox_evt_ci4_lead_1001_created_0
X-Signature: <hmac_hex>
Idempotency-Key: evt_ci4_lead_1001_created
Content-Type: application/json`}
        </pre>
      </Card>

      <Card
        className="afx-section"
        title="Version 2 header authentication"
        description="Same JSON body as version 1. Authorization bearer secret plus X-Request-Timestamp (±300 seconds)."
      >
        <p>
          Primary webhook: <code>{webhookV2BaseUrl}/leads</code>
        </p>
        <DataTable
          caption="Version 2 request headers"
          headers={['Header', 'Required', 'Example', 'Notes']}
        >
          {CI4_AUTH_HEADERS_V2.map((header) => (
            <tr key={header.name}>
              <td>
                <code>{header.name}</code>
              </td>
              <td>{header.required ? 'Yes' : 'Optional'}</td>
              <td>
                <code>{header.example}</code>
              </td>
              <td>{header.description}</td>
            </tr>
          ))}
        </DataTable>
      </Card>

      <Card
        className="afx-section"
        title="Payload parameters"
        description="POST /leads body fields. Map CI4 dynamic fields under Integrations → field mappings."
      >
        <DataTable
          caption="Lead sync payload fields"
          headers={['Field', 'Type', 'Required', 'Notes']}
        >
          {CI4_LEAD_PAYLOAD_FIELDS.map((field) => (
            <tr key={field.path}>
              <td>
                <code>{field.path}</code>
              </td>
              <td>{field.type}</td>
              <td>{field.required ? 'Yes' : 'No'}</td>
              <td>{field.notes}</td>
            </tr>
          ))}
        </DataTable>
      </Card>

      <Card
        className="afx-section"
        title="Example payloads"
        description="Copy these into your CI4 outbox. Reuse event_id on retries; mint a new X-Request-Id each attempt."
      >
        <h3 style={{ margin: '0 0 0.35rem', fontSize: '1rem' }}>POST /leads</h3>
        <pre style={codeBlockStyle} tabIndex={0}>
          {JSON.stringify(CI4_LEAD_SYNC_PAYLOAD_EXAMPLE, null, 2)}
        </pre>
        <h3 style={{ margin: '1.25rem 0 0.35rem', fontSize: '1rem' }}>POST /lead-events</h3>
        <pre style={codeBlockStyle} tabIndex={0}>
          {JSON.stringify(CI4_LEAD_EVENT_PAYLOAD_EXAMPLE, null, 2)}
        </pre>
      </Card>

      <Card
        className="afx-section"
        title="CI4 PHP example"
        description="Version 1 signs an HMAC. Version 2 sends the integration secret as a bearer token."
      >
        <h3 style={{ margin: '0 0 0.35rem', fontSize: '1rem' }}>Version 1</h3>
        <pre style={codeBlockStyle} tabIndex={0}>
          {phpSnippet}
        </pre>
        <h3 style={{ margin: '1.25rem 0 0.35rem', fontSize: '1rem' }}>Version 2</h3>
        <pre style={codeBlockStyle} tabIndex={0}>
          {phpSnippetV2}
        </pre>
      </Card>
    </div>
  );
}
