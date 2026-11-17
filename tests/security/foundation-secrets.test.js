'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === 'node_modules' ||
      entry.name === '.git' ||
      entry.name === '.next' ||
      entry.name === 'dist'
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

describe('M01.8 secret handling guards', () => {
  it('does not commit .env files with secrets and keeps examples placeholder-only', () => {
    const files = walk(root);
    const envFiles = files.filter((f) => /(^|\/)\.env(\.|$)/.test(path.relative(root, f)));
    for (const file of envFiles) {
      assert.match(path.basename(file), /\.example$/);
      const content = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(content, /eyJ[A-Za-z0-9_-]{20,}/);
      assert.doesNotMatch(content, /sk_live|ghp_[A-Za-z0-9]/);
    }
  });

  it('keeps service role usage server-oriented in admin source', () => {
    const envHelper = fs.readFileSync(
      path.join(root, 'apps/admin/src/lib/supabase/env.ts'),
      'utf8',
    );
    assert.match(envHelper, /SUPABASE_SERVICE_ROLE_KEY/);
    assert.match(envHelper, /server-only/i);
  });
});
