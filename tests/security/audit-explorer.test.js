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
    // Assignments: Unassign goes through AssignmentStatusButton, which asks for
    // confirmation in a modal dialog before posting status=inactive.
    const assignmentTable = fs.readFileSync(
      path.join(root, 'apps/admin/src/components/assignments-table.tsx'),
      'utf8',
    );
    const statusButton = fs.readFileSync(
      path.join(root, 'apps/admin/src/components/assignment-status-button.tsx'),
      'utf8',
    );
    assert.match(assignments, /AssignmentsTable/);
    assert.match(assignmentTable, /AssignmentStatusButton/);
    assert.match(statusButton, /Unassign this affiliate from the campaign\?/);
    assert.match(statusButton, /showModal\(\)/);
    // The submit that sets status=inactive only exists inside the confirm dialog.
    assert.match(statusButton, /<dialog[\s\S]*name="status" value="inactive"[\s\S]*<\/dialog>|function ConfirmUnassign[\s\S]*value="inactive"/);
  });
});
