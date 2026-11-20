'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === '.git') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

describe('M09 integration secret hygiene', () => {
  it('does not commit plaintext HMAC secrets or service-role material in examples/docs', () => {
    const files = walk(path.join(root, 'examples'))
      .concat(walk(path.join(root, 'docs/integration')))
      .concat(walk(path.join(root, 'docs/contracts')));
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(text, /affluxa_sk_[A-Za-z0-9_-]{20,}/);
      assert.doesNotMatch(text, /service_role_eyJ/);
      assert.doesNotMatch(text, /BEGIN PRIVATE KEY/);
    }
  });

  it('documents one-time secret display and encryption env var', () => {
    const runbook = fs.readFileSync(
      path.join(root, 'docs/integration/M09_RUNBOOK.md'),
      'utf8',
    );
    assert.match(runbook, /AFFLUXA_CREDENTIAL_ENCRYPTION_KEY/);
    assert.match(runbook, /copy secret once|Issue key/i);

    const envExample = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
    assert.match(envExample, /AFFLUXA_CREDENTIAL_ENCRYPTION_KEY/);
  });

  it('keeps integration API on public middleware path (HMAC not session cookies)', () => {
    const middleware = fs.readFileSync(
      path.join(root, 'apps/admin/src/lib/supabase/middleware.ts'),
      'utf8',
    );
    assert.match(middleware, /\/api\/v1\/integration/);
  });

  it('does not put newly issued secrets into URL query strings', () => {
    const page = fs.readFileSync(
      path.join(root, 'apps/admin/src/app/integrations/[id]/page.tsx'),
      'utf8',
    );
    // Issue / rotate key server actions live in actions.ts; the page consumes the one-time token.
    const actions = fs.readFileSync(
      path.join(root, 'apps/admin/src/app/integrations/actions.ts'),
      'utf8',
    );
    assert.doesNotMatch(page, /\?secret=/);
    assert.doesNotMatch(actions, /\?secret=/);
    assert.match(actions, /stashOneTimeSecret\(result\.value\.secret/);
    assert.match(actions, /\?issued=\$\{encodeURIComponent\(token\)\}/);
    assert.match(page, /consumeOneTimeSecret/);
  });
});
