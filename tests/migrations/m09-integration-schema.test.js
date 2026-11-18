'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const migrationsDir = path.join(root, 'supabase/migrations');

function readAllMigrations() {
  return fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8'))
    .join('\n');
}

describe('M09 integration schema migrations', () => {
  it('defines integrations registry and encrypted API keys', () => {
    const sql = readAllMigrations();
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.integrations/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.integration_api_keys/);
    assert.match(sql, /secret_encrypted/);
    assert.match(sql, /secret_hash/);
    assert.match(sql, /integrations_admin_all/);
  });

  it('defines unique lead identity and immutable event tables', () => {
    const sql = readAllMigrations();
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.leads/);
    assert.match(sql, /leads_external_identity_unique/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.integration_events/);
    assert.match(sql, /integration_events_unique/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.lead_status_history/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.integration_request_logs/);
  });

  it('blocks affiliate access to leads and credentials via admin-only SELECT policies', () => {
    const sql = readAllMigrations();
    assert.match(sql, /leads_admin_select/);
    assert.match(sql, /integration_api_keys_admin_select/);
    assert.match(sql, /FORCE ROW LEVEL SECURITY/);
    // Leads SELECT policy must be admin-gated (is_admin), never current_affiliate_id.
    assert.match(
      sql,
      /CREATE POLICY leads_admin_select\s+ON public\.leads\s+FOR SELECT TO authenticated\s+USING \(public\.is_admin\(\)\)/,
    );
    assert.doesNotMatch(
      sql,
      /CREATE POLICY\s+\w+\s+ON public\.leads\s+FOR SELECT[\s\S]{0,200}current_affiliate_id/i,
    );
  });

  it('ships rotator accepted conversion + WhatsApp queue stubs with idempotent RPCs', () => {
    const sql = readAllMigrations();
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.rotator_accepted_conversions/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.notification_queue/);
    assert.match(sql, /reserve_rotator_accepted_conversion/);
    assert.match(sql, /enqueue_sold_whatsapp_notification/);
    assert.match(sql, /rotator_accepted_conversions_lead_unique/);
  });
});
