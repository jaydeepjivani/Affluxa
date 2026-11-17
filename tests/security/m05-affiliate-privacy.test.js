'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.(ts|tsx|js|md)$/.test(entry.name)) files.push(full);
  }
  return files;
}

describe('M05 affiliate privacy guards', () => {
  it('does not expose admin lead detail routes under affiliate BFF', () => {
    const apiRoot = path.join(root, 'apps/admin/src/app/api/affiliate');
    const files = walk(apiRoot);
    assert.ok(files.length > 0, 'expected affiliate API routes');
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(src, /from\('leads'\)/);
      assert.doesNotMatch(src, /fields\s*:/);
      assert.doesNotMatch(src, /requirePermission\('leads\./);
    }
  });

  it('affiliate app navigation registry excludes leads', () => {
    const app = read('apps/affiliate/src/app/App.ts');
    assert.doesNotMatch(app, /\/leads/);
    const nav = read('apps/affiliate/src/navigation/routes.ts');
    assert.doesNotMatch(nav, /\/leads/);
  });

  it('permissions keep affiliates away from leads and rotator admin', () => {
    const perms = read('packages/shared/src/permissions.ts');
    assert.match(perms, /affiliate\.dashboard\.read/);
    assert.match(perms, /affiliate\.postbacks\.manage_self/);
    assert.match(perms, /affiliate:\s*\[[\s\S]*affiliate\.links\.read/);
    assert.doesNotMatch(
      perms,
      /affiliate:\s*\[[^\]]*leads\.read/,
    );
  });

  it('documents aggregate-only and no lead SELECT invariants', () => {
    const baseline = read('docs/baseline/AFFILIATE_PORTAL.md');
    assert.match(baseline, /aggregate-only/i);
    assert.match(baseline, /ADR-002/);
    assert.match(baseline, /never SELECT lead/i);
  });

  it('hardens secret ciphertext and rotator notes against affiliate clients', () => {
    const hardening = read(
      'supabase/migrations/20261117150100_m05_affiliate_portal_hardening.sql',
    );
    assert.match(hardening, /secret_encrypted/);
    assert.match(hardening, /REVOKE ALL ON TABLE public\.postback_configs/);
    assert.match(hardening, /list_affiliate_rotator_links/);
    assert.match(hardening, /guard_affiliate_notification_insert/);
  });

  it('supports Bearer auth and JSON 401 for affiliate API middleware', () => {
    const middleware = read('apps/admin/src/lib/supabase/middleware.ts');
    assert.match(middleware, /pathname\.startsWith\('\/api\/'\)/);
    assert.match(middleware, /Bearer/);
    assert.match(middleware, /status: 401/);
    const session = read('apps/admin/src/lib/auth/affiliate-session.ts');
    assert.match(session, /Bearer/);
    assert.match(session, /getUser\(bearer\)/);
  });
});
