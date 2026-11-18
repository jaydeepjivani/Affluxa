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

describe('M06 WhatsApp schema migrations', () => {
  it('defines GREEN-API settings without plaintext token columns for clients', () => {
    const sql = readAllMigrations();
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.whatsapp_settings/);
    assert.match(sql, /token_encrypted/);
    assert.match(sql, /webhook_secret_hash/);
    assert.match(sql, /whatsapp_settings_admin_all/);
    assert.doesNotMatch(
      sql,
      /GRANT SELECT \(.*token_encrypted.*\) ON TABLE public\.whatsapp_settings/i,
    );
  });

  it('extends preferences and defines templates, rules, logs, status history', () => {
    const sql = readAllMigrations();
    assert.match(sql, /event_preferences/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.notification_templates/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.notification_template_versions/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.notification_rules/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.notification_logs/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.notification_status_history/);
    assert.match(sql, /notification_status_history_provider_event_unique/);
  });

  it('extends notification_queue and ships claim/enqueue RPCs', () => {
    const sql = readAllMigrations();
    assert.match(sql, /delivery_status/);
    assert.match(sql, /provider_message_id/);
    assert.match(sql, /claim_notification_queue_batch/);
    assert.match(sql, /enqueue_sold_whatsapp_notification/);
    assert.match(sql, /FOR UPDATE SKIP LOCKED/);
    assert.match(
      sql,
      /GRANT EXECUTE ON FUNCTION public\.enqueue_sold_whatsapp_notification[\s\S]*TO service_role/,
    );
    assert.match(
      sql,
      /GRANT EXECUTE ON FUNCTION public\.claim_notification_queue_batch[\s\S]*TO service_role/,
    );
    assert.match(sql, /status = 'processing'/);
    assert.match(sql, /locked_at < timezone\('utc', now\(\)\) - p_stale_after/);
  });

  it('keeps notification logs admin-gated without affiliate raw-log SELECT', () => {
    const sql = readAllMigrations();
    assert.match(sql, /notification_logs_admin_select/);
    assert.doesNotMatch(
      sql,
      /CREATE POLICY notification_logs_affiliate_select/,
    );
    assert.match(sql, /FORCE ROW LEVEL SECURITY/);
  });
});
