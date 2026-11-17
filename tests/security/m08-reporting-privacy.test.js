'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('M08 reporting privacy and authorization', () => {
  it('admin analytics APIs require reports permissions', () => {
    const dashboard = read(
      'apps/admin/src/app/api/analytics/dashboard/route.ts',
    );
    const exp = read('apps/admin/src/app/api/analytics/export/route.ts');
    assert.match(dashboard, /reports\.read/);
    assert.match(exp, /reports\.export/);
  });

  it('affiliate reports route scopes to session affiliate_id', () => {
    const route = read('apps/admin/src/app/api/affiliate/reports/route.ts');
    assert.match(route, /requireAffiliatePermission/);
    assert.match(route, /profile\.affiliate_id/);
    assert.match(route, /Ignore client-supplied affiliate_id/);
  });

  it('affiliate export route is session-scoped and aggregate-only', () => {
    const route = read(
      'apps/admin/src/app/api/affiliate/reports/export/route.ts',
    );
    assert.match(route, /affiliate_aggregates/);
    assert.match(route, /requireAffiliatePermission/);
    assert.match(route, /profile\.affiliate_id/);
    assert.match(route, /Ignore any client affiliate_id/);
  });

  it('export module blocks affiliate admin reports and scheduled jobs', () => {
    const exportsSrc = read('packages/shared/src/report-exports.ts');
    assert.match(exportsSrc, /SCHEDULED_REPORTS_APPROVED = false/);
    assert.match(
      exportsSrc,
      /Affiliates may only export own aggregate reports/,
    );
    assert.match(exportsSrc, /fields/);
  });

  it('audit explorer redacts sensitive metadata', () => {
    const page = read('apps/admin/src/app/audit-logs/page.tsx');
    const svc = read('apps/admin/src/lib/audit/audit-service.ts');
    assert.match(page, /audit\.read/);
    assert.match(svc, /toAuditExplorerRecord/);
    assert.match(svc, /AUDIT_RETENTION_DAYS/);
  });
});
