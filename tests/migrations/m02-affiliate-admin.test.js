'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const migration = path.join(
  root,
  'supabase/migrations/20261117092000_m02_affiliate_admin.sql',
);

describe('M02.1 affiliate admin migration', () => {
  it('adds admin-only notes table and audit insert policy', () => {
    assert.ok(fs.existsSync(migration));
    const sql = fs.readFileSync(migration, 'utf8');
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.affiliate_admin_notes/);
    assert.match(sql, /FORCE ROW LEVEL SECURITY/);
    assert.match(sql, /affiliate_admin_notes_admin_all/);
    assert.match(sql, /admin_audit_logs_admin_insert/);
    assert.match(sql, /GRANT INSERT ON TABLE public\.admin_audit_logs/);
    assert.match(sql, /primary_contact_name/);
    // Notes policies must require is_admin — never current_affiliate_id.
    assert.doesNotMatch(sql, /affiliate_admin_notes[\s\S]{0,400}current_affiliate_id/i);
  });

  it('keeps notes admin-only (no authenticated grant without is_admin policy)', () => {
    const sql = fs.readFileSync(migration, 'utf8');
    assert.match(sql, /USING \(public\.is_admin\(\)\)/);
    assert.match(sql, /WITH CHECK \(public\.is_admin\(\)\)/);
  });
});
