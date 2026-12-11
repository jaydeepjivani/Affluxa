'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const migrationsDir = path.join(root, 'supabase/migrations');

function migrationFiles() {
  return fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

function readAllMigrations() {
  return migrationFiles()
    .map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8'))
    .join('\n');
}

describe('M01.2 foundation migrations', () => {
  it('ships timestamp-ordered SQL migrations', () => {
    const files = migrationFiles();
    assert.ok(files.length >= 4, 'expected foundation migration set');
    const names = [...files];
    assert.deepEqual(names, [...names].sort(), 'migrations must be sorted by filename');
    for (const file of files) {
      assert.match(file, /^\d{14}_.+\.sql$/);
    }
    const versions = files.map((file) => file.slice(0, 14));
    assert.equal(new Set(versions).size, versions.length, 'each migration version must be unique');
  });

  it('defines core identity schema, UUID defaults and role constraints', () => {
    const sql = readAllMigrations();
    assert.match(sql, /CREATE TYPE public\.app_role/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.affiliate_companies/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.profiles/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.admin_audit_logs/);
    assert.match(sql, /gen_random_uuid\(\)/);
    assert.match(sql, /REFERENCES auth\.users/);
    assert.match(sql, /profiles_affiliate_role_requires_company/);
    assert.match(sql, /profiles_admin_has_no_affiliate/);
  });

  it('enables forced RLS and blocks client profile inserts / role escalation paths', () => {
    const sql = readAllMigrations();
    assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
    assert.match(sql, /FORCE ROW LEVEL SECURITY/);
    assert.match(sql, /profiles_update_self_non_privileged/);
    assert.match(sql, /current_profile_role\(\)/);
    assert.doesNotMatch(
      sql,
      /CREATE POLICY\s+\w+\s+ON public\.profiles\s+FOR INSERT/i,
    );
  });

  it('documents migration strategy and provides non-secret seed + env example', () => {
    assert.ok(fs.existsSync(path.join(root, 'docs/baseline/MIGRATION_STRATEGY.md')));
    assert.ok(fs.existsSync(path.join(root, 'supabase/seed/00_foundation.sql')));
    assert.ok(fs.existsSync(path.join(root, '.env.example')));
    const seed = fs.readFileSync(path.join(root, 'supabase/seed/00_foundation.sql'), 'utf8');
    assert.doesNotMatch(seed, /service_role|GREEN_API|sk_live/i);
    const envExample = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
    assert.match(envExample, /SUPABASE_SERVICE_ROLE_KEY/);
    assert.match(envExample, /Never commit real secrets/i);
  });

  it('records that live apply requires Docker/credentials when unavailable', () => {
    const strategy = fs.readFileSync(
      path.join(root, 'docs/baseline/MIGRATION_STRATEGY.md'),
      'utf8',
    );
    assert.match(strategy, /Docker/);
    assert.match(strategy, /secret store/i);
  });
});
