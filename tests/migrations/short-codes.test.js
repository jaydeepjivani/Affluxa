'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sql = fs.readFileSync(
  path.join(__dirname, '../../supabase/migrations/20261205210000_entity_short_codes.sql'),
  'utf8',
);

describe('public short codes migration', () => {
  it('registers one global 9-digit code for every tracking module', () => {
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.entity_short_codes/);
    assert.match(sql, /code ~ '\^\[1-9\]\[0-9\]\{8\}\$'/);
    for (const table of [
      'affiliate_companies',
      'campaigns',
      'rotators',
      'rotator_destinations',
      'landing_pages',
    ]) {
      assert.match(sql, new RegExp(`ALTER TABLE public\\.${table}`));
      assert.match(sql, new RegExp(`${table}_short_code_uidx`));
    }
    assert.match(sql, /UPDATE public\.affiliate_companies SET short_code = NULL WHERE short_code IS NULL/);
    assert.match(sql, /BEFORE INSERT OR UPDATE ON public\.campaigns/);
    assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.list_affiliate_rotator_links\(\) TO authenticated/);
  });
});
