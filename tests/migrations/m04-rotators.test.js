'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const migration = path.join(
  root,
  'supabase/migrations/20261117140000_m04_rotators.sql',
);

describe('M04 rotator migrations', () => {
  it('creates rotator tables with unique slug, weights/caps and admin RLS', () => {
    assert.ok(fs.existsSync(migration));
    const sql = fs.readFileSync(migration, 'utf8');
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.rotators/);
    assert.match(sql, /rotators_slug_uidx/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.rotator_destinations/);
    assert.match(sql, /weight integer NOT NULL/);
    assert.match(sql, /daily_cap integer/);
    assert.match(sql, /rotator_destinations_one_fallback_uidx/);
    assert.match(sql, /rotator_destinations_fallback_no_cap/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.rotator_clicks/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.rotator_daily_stats/);
    assert.match(sql, /PRIMARY KEY \(rotator_id, destination_id, business_date\)/);
    assert.match(sql, /FORCE ROW LEVEL SECURITY/);
    assert.match(sql, /rotators_admin_all/);
    assert.match(sql, /USING \(public\.is_admin\(\)\)/);
  });

  it('extends reserve_rotator_accepted_conversion with daily counter and fallback skip', () => {
    const sql = fs.readFileSync(migration, 'utf8');
    assert.match(sql, /CREATE OR REPLACE FUNCTION public\.reserve_rotator_accepted_conversion/);
    assert.match(sql, /v_is_fallback/);
    assert.match(sql, /RETURN 'cap_full'/);
    assert.match(sql, /rotator_daily_stats/);
    assert.match(sql, /pg_advisory_xact_lock/);
    assert.match(sql, /p_occurred_at/);
    assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.reserve_rotator_accepted_conversion/);
  });
});
