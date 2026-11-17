'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

describe('M02.6 audit explorer guards', () => {
  it('requires audit.read on audit API/page', () => {
    const api = fs.readFileSync(
      path.join(root, 'apps/admin/src/app/api/audit-logs/route.ts'),
      'utf8',
    );
    const page = fs.readFileSync(
      path.join(root, 'apps/admin/src/app/audit-logs/page.tsx'),
      'utf8',
    );
    assert.match(api, /audit\.read/);
    assert.match(page, /audit\.read/);
  });

  it('ships confirmations for destructive campaign/assignment actions', () => {
    const campaign = fs.readFileSync(
      path.join(root, 'apps/admin/src/app/campaigns/[id]/page.tsx'),
      'utf8',
    );
    const assignments = fs.readFileSync(
      path.join(root, 'apps/admin/src/app/assignments/page.tsx'),
      'utf8',
    );
    assert.match(campaign, /ConfirmSubmitButton/);
    assert.match(assignments, /ConfirmSubmitButton/);
  });
});
