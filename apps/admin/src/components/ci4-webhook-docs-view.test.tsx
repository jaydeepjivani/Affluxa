import { mkdirSync, writeFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Ci4WebhookDocsView } from './ci4-webhook-docs-view';

describe('Ci4WebhookDocsView', () => {
  it('renders webhook URL, headers, and payload for CI4 operators', () => {
    const markup = renderToStaticMarkup(
      createElement(Ci4WebhookDocsView, {
        webhookBaseUrl: 'http://127.0.0.1:3000/api/v1/integration',
      }),
    );

    expect(markup).toContain('http://127.0.0.1:3000/api/v1/integration/leads');
    expect(markup).toContain('X-Integration-Key');
    expect(markup).toContain('X-Signature');
    expect(markup).toContain('event_id');
    expect(markup).toContain('external_lead_id');
    expect(markup).toContain('hash_hmac');
    expect(markup).toContain('/api/v2/integration/leads');
    expect(markup).toContain('Authorization: Bearer');
    expect(markup).toContain('Version 1');
    expect(markup).toContain('Version 2');

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>CI4 webhook API</title>
  <link rel="stylesheet" href="http://127.0.0.1:3000/_next/static/css/app/layout.css" />
  <style>
    body { margin: 0; font-family: "IBM Plex Sans", system-ui, sans-serif; background: #fafaf9; color: #1c1917; }
    .preview { max-width: 960px; margin: 0 auto; padding: 1.5rem; }
    .afx-card { background: #fff; border: 1px solid #e7e5e4; border-radius: 12px; padding: 1.25rem; margin: 1rem 0; }
    .afx-card-title { margin: 0 0 .25rem; font-size: 1.15rem; }
    .afx-card-desc { margin: 0 0 1rem; color: #57534e; }
    .afx-kv { display: grid; grid-template-columns: 11rem 1fr; gap: .5rem 1rem; }
    .afx-kv dt { color: #57534e; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: .5rem .35rem; border-bottom: 1px solid #e7e5e4; vertical-align: top; }
    code { background: #f5f5f4; padding: .05rem .3rem; border-radius: 4px; }
    .afx-badge { display: inline-flex; gap: .3rem; align-items: center; background: #fff1f2; color: #e11d48; border-radius: 999px; padding: .1rem .5rem; font-size: .78rem; }
  </style>
</head>
<body>
  <div class="preview">
    <h1>CI4 webhook API</h1>
    <p>Use this URL from CodeIgniter 4 with HMAC header authentication. Data flows CI4 → Affluxa.</p>
    ${markup}
  </div>
</body>
</html>`;

    mkdirSync('/opt/cursor/artifacts', { recursive: true });
    writeFileSync('/opt/cursor/artifacts/ci4-webhook-api-preview.html', html);
  });
});
