'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

describe('M01.5 system settings migration', () => {
  it('creates singleton settings with admin-only write and history audit', () => {
    const sql = fs.readFileSync(
      path.join(root, 'supabase/migrations/20261117090500_system_settings.sql'),
      'utf8',
    );
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.system_settings/);
    assert.match(sql, /CHECK \(id = 1\)/);
    assert.match(sql, /system_settings_admin_update/);
    assert.match(sql, /system_settings_history/);
    assert.match(sql, /admin_audit_logs_admin_insert/);
  });
});
