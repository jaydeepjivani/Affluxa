'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sql = fs.readFileSync(
  path.join(__dirname, '../../supabase/migrations/20261211193000_affiliate_dashboard_clicks_types.sql'),
  'utf8',
);

describe('affiliate dashboard visit counts', () => {
  it('counts rotator clicks for the session affiliate only', () => {
    assert.match(sql, /FROM public\.rotator_clicks c/);
    assert.match(sql, /c\.affiliate_id = v_affiliate_id/);
    assert.match(sql, /currency::text/);
    assert.match(sql, /'clicks', t\.clicks/);
    assert.match(sql, /current_affiliate_id\(\)/);
    assert.doesNotMatch(sql, /'click_id'/);
    assert.doesNotMatch(sql, /redirect_url/);
    assert.doesNotMatch(sql, /user_agent/);
  });
});
