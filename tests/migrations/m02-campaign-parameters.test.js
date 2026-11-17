'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

describe('M02.5 campaign parameters migration', () => {
  it('creates profile and mapping tables with admin-only RLS', () => {
    const sql = fs.readFileSync(
      path.join(
        root,
        'supabase/migrations/20261117096000_m02_campaign_parameters.sql',
      ),
      'utf8',
    );
    assert.match(sql, /campaign_parameter_profiles/);
    assert.match(sql, /campaign_parameter_mappings/);
    assert.match(sql, /FORCE ROW LEVEL SECURITY/);
    assert.match(sql, /USING \(public\.is_admin\(\)\)/);
  });
});
