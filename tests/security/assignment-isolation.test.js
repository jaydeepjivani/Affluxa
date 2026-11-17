'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

describe('M02.4 assignment isolation', () => {
  it('limits affiliate SELECT to own active assignments', () => {
    const sql = fs.readFileSync(
      path.join(
        root,
        'supabase/migrations/20261117095000_m02_affiliate_campaigns.sql',
      ),
      'utf8',
    );
    assert.match(sql, /current_affiliate_id\(\)/);
    assert.doesNotMatch(
      sql,
      /CREATE POLICY\s+\w+\s+ON public\.affiliate_campaigns\s+FOR INSERT/i,
    );
  });

  it('requires campaigns.manage on assignment APIs', () => {
    for (const route of [
      'apps/admin/src/app/api/affiliate-campaigns/route.ts',
      'apps/admin/src/app/api/affiliate-campaigns/[id]/route.ts',
    ]) {
      const content = fs.readFileSync(path.join(root, route), 'utf8');
      assert.match(content, /campaigns\.manage/);
    }
  });
});
