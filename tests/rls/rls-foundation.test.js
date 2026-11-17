'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

describe('M01.4 RLS foundation artifacts', () => {
  it('ships hardening migration that denies affiliate lead access', () => {
    const sql = fs.readFileSync(
      path.join(
        root,
        'supabase/migrations/20261117090400_foundation_rls_isolation_hardening.sql',
      ),
      'utf8',
    );
    assert.match(sql, /lead_projections/);
    assert.match(sql, /lead_projections_admin_select/);
    assert.match(sql, /USING \(public\.is_admin\(\)\)/);
    const policyBlocks = [...sql.matchAll(/CREATE POLICY[\s\S]*?;/gi)].map((m) => m[0]);
    const leadPolicies = policyBlocks.filter((block) =>
      /ON public\.lead_projections/i.test(block),
    );
    assert.equal(leadPolicies.length, 1);
    assert.match(leadPolicies[0], /is_admin\(\)/);
    assert.doesNotMatch(leadPolicies[0], /current_affiliate_id\(/);
  });

  it('documents cross-affiliate SQL scenarios and permission matrix', () => {
    assert.ok(fs.existsSync(path.join(root, 'supabase/tests/rls_cross_affiliate.sql')));
    assert.ok(fs.existsSync(path.join(root, 'docs/baseline/RLS_PERMISSIONS.md')));
    const docs = fs.readFileSync(
      path.join(root, 'docs/baseline/RLS_PERMISSIONS.md'),
      'utf8',
    );
    assert.match(docs, /ADR-002/);
    assert.match(docs, /lead_projections/);
  });
});
