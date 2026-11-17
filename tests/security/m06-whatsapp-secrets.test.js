'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('M06 WhatsApp secret and privacy hygiene', () => {
  it('documents encryption key and GREEN-API env placeholders without real secrets', () => {
    const envExample = read('.env.example');
    assert.match(envExample, /AFFLUXA_CREDENTIAL_ENCRYPTION_KEY/);
    assert.match(envExample, /GREEN_API_/);
    assert.doesNotMatch(envExample, /affluxa_sk_[A-Za-z0-9_-]{20,}/);
    assert.doesNotMatch(envExample, /Bearer\s+[A-Za-z0-9._-]{20,}/);

    const runbook = read('docs/baseline/WHATSAPP.md');
    assert.match(runbook, /AFFLUXA_CREDENTIAL_ENCRYPTION_KEY/);
    assert.match(runbook, /never returned/i);
    assert.match(runbook, /webhook/i);
  });

  it('keeps GREEN-API webhook on public middleware path (secret auth, not session)', () => {
    const middleware = read('apps/admin/src/lib/supabase/middleware.ts');
    assert.match(middleware, /\/api\/webhooks\/green-api/);
  });

  it('admin WhatsApp UI never echoes token fields from settings JSON', () => {
    const page = read('apps/admin/src/app/whatsapp/page.tsx');
    assert.doesNotMatch(page, /token_encrypted/);
    assert.doesNotMatch(page, /api_token\}/);
    assert.match(page, /has_token|token_last4/);
  });

  it('restricts WhatsApp admin permissions to admin roles in shared model', () => {
    const permissions = read('packages/shared/src/permissions.ts');
    assert.match(permissions, /whatsapp\.manage/);
    assert.match(permissions, /notifications\.read/);
    // Affiliate role block must not include whatsapp.manage
    const affiliateBlock = permissions.match(
      /affiliate:\s*\[[\s\S]*?\],/,
    );
    assert.ok(affiliateBlock);
    assert.doesNotMatch(affiliateBlock[0], /whatsapp\.manage/);
    assert.doesNotMatch(affiliateBlock[0], /notifications\.read/);
  });
});
