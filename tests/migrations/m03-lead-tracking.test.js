'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('M03 lead/tracking/postback migrations', () => {
  it('extends canonical leads with filter logs and admin indexes', () => {
    const sql = read(
      'supabase/migrations/20261117130000_m03_lead_admin_schema.sql',
    );
    assert.match(sql, /lead_filter_logs/);
    assert.match(sql, /leads_external_lead_id_idx/);
    assert.match(sql, /lead_filter_logs_admin_select/);
    assert.match(sql, /USING \(public\.is_admin\(\)\)/);
    assert.doesNotMatch(sql, /current_affiliate_id/);
    assert.match(sql, /lead_projections_canonical/);
    assert.match(sql, /REVOKE ALL ON TABLE public\.lead_projections_canonical/);
  });

  it('creates tracking link generation table with admin RLS', () => {
    const sql = read(
      'supabase/migrations/20261117130100_m03_tracking_links.sql',
    );
    assert.match(sql, /tracking_link_generations/);
    assert.match(sql, /tracking_link_generations_admin_all/);
    assert.match(sql, /is_admin\(\)/);
  });

  it('creates postback configs/logs with https and idempotency constraints', () => {
    const sql = read('supabase/migrations/20261117130200_m03_postbacks.sql');
    assert.match(sql, /postback_configs/);
    assert.match(sql, /postback_logs/);
    assert.match(sql, /url_template ~\* '\^https:\/\//);
    assert.match(sql, /postback_logs_idempotency_unique/);
    assert.match(sql, /secret_encrypted/);
    assert.doesNotMatch(sql, /current_affiliate_id/);
  });

  it('adds an optional lead-status gate and records the status on each attempt', () => {
    const sql = read('supabase/migrations/20261207120000_postback_fire_on_status.sql');
    assert.match(sql, /fire_on_status text\[\]/);
    assert.match(sql, /lead_status text/);
    assert.match(sql, /postback_logs_external_lead_idx/);
    assert.match(sql, /GRANT SELECT \(fire_on_status\)/);
    assert.match(sql, /'sold'/);
    assert.match(sql, /'rejected'/);
  });
});
