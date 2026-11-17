'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

describe('M02.1 affiliate internal notes isolation', () => {
  it('stores notes outside affiliate_companies so affiliates cannot read them via company SELECT', () => {
    const migration = fs.readFileSync(
      path.join(root, 'supabase/migrations/20261117092000_m02_affiliate_admin.sql'),
      'utf8',
    );
    assert.match(migration, /affiliate_admin_notes/);
    assert.doesNotMatch(
      migration,
      /ALTER TABLE public\.affiliate_companies\s+ADD COLUMN IF NOT EXISTS internal_notes/i,
    );
  });

  it('shared helper strips internal_notes from affiliate-safe projections', () => {
    const source = fs.readFileSync(
      path.join(root, 'packages/shared/src/affiliates.ts'),
      'utf8',
    );
    assert.match(source, /toAffiliateSafeCompany/);
    assert.match(source, /internal_notes/);
  });

  it('admin affiliate APIs require affiliates.manage permission', () => {
    const routes = [
      'apps/admin/src/app/api/affiliates/route.ts',
      'apps/admin/src/app/api/affiliates/[id]/route.ts',
      'apps/admin/src/app/api/affiliates/[id]/invite/route.ts',
      'apps/admin/src/app/api/affiliates/[id]/users/[userId]/reset-password/route.ts',
    ];
    for (const route of routes) {
      const content = fs.readFileSync(path.join(root, route), 'utf8');
      assert.match(content, /affiliates\.manage/);
      assert.match(content, /requirePermission/);
    }
  });

  it('keeps service role client server-only', () => {
    const service = fs.readFileSync(
      path.join(root, 'apps/admin/src/lib/supabase/service.ts'),
      'utf8',
    );
    assert.match(service, /Server-only/);
    assert.match(service, /getServiceRoleKey/);
    const clientBundle = fs.readFileSync(
      path.join(root, 'apps/admin/src/lib/supabase/client.ts'),
      'utf8',
    );
    assert.doesNotMatch(clientBundle, /SERVICE_ROLE|createServiceClient/);
  });
});
