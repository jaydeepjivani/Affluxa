'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

describe('M02.2 campaign authorization posture', () => {
  it('requires campaigns.manage on API routes', () => {
    for (const route of [
      'apps/admin/src/app/api/campaigns/route.ts',
      'apps/admin/src/app/api/campaigns/[id]/route.ts',
    ]) {
      const content = fs.readFileSync(path.join(root, route), 'utf8');
      assert.match(content, /campaigns\.manage/);
      assert.match(content, /requirePermission/);
    }
  });

  it('keeps campaign table admin-only until assignment module', () => {
    const sql = fs.readFileSync(
      path.join(
        root,
        'supabase/migrations/20261117093000_m02_campaign_management.sql',
      ),
      'utf8',
    );
    assert.match(sql, /affiliate visibility is assignment-scoped in M02\.4/i);
    assert.doesNotMatch(
      sql,
      /CREATE POLICY\s+\w+_affiliate_select\s+ON public\.campaigns/i,
    );
  });
});
