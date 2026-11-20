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
    // Campaigns: Archive (terminal) goes through CampaignLifecycle, which asks for
    // confirmation in a modal dialog before posting status=archived.
    const lifecycle = fs.readFileSync(
      path.join(root, 'apps/admin/src/components/campaign-lifecycle.tsx'),
      'utf8',
    );
    assert.match(campaign, /CampaignLifecycle/);
    assert.match(lifecycle, /Archive this campaign\? Archived is terminal\./);
    assert.match(lifecycle, /onClick=\{\(\) => dialogRef\.current\?\.showModal\(\)\}/);
    assert.equal(lifecycle.match(/value="archived"/g)?.length, 1);
    const confirmArchive = lifecycle.slice(
      lifecycle.indexOf('function ConfirmArchive'),
      lifecycle.indexOf('function StatusSubmit'),
    );
    assert.match(confirmArchive, /type="submit" name="status" value="archived"/);
    const archiveDialog = lifecycle.slice(lifecycle.indexOf('<dialog'), lifecycle.indexOf('</dialog>'));
    assert.match(archiveDialog, /<ConfirmArchive /);
    // The trigger is a plain button, and the dialog (with its submit) lives inside the status form.
    assert.match(lifecycle, /type="button"[\s\S]{0,200}onClick=\{\(\) => dialogRef\.current\?\.showModal\(\)\}/);
    const statusForm = lifecycle.slice(lifecycle.indexOf('<form action={action}'), lifecycle.indexOf('</form>'));
    assert.match(statusForm, /<dialog[\s\S]*<ConfirmArchive [\s\S]*<\/dialog>/);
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
    // The visible Unassign trigger only opens the modal; it never submits.
    assert.match(statusButton, /type="button"[^>]*\n[^<]*aria-haspopup="dialog"\s*\n\s*onClick=\{\(\) => dialogRef\.current\?\.showModal\(\)\}/);
    // Exactly one submit sets status=inactive, it lives in ConfirmUnassign, and
    // ConfirmUnassign is rendered inside the <dialog>.
    assert.equal(statusButton.match(/value="inactive"/g)?.length, 1);
    const confirmFn = statusButton.slice(
      statusButton.indexOf('function ConfirmUnassign'),
      statusButton.indexOf('function ActivateButton'),
    );
    assert.match(confirmFn, /type="submit" name="status" value="inactive"/);
    const dialogBlock = statusButton.slice(statusButton.indexOf('<dialog'), statusButton.indexOf('</dialog>'));
    assert.match(dialogBlock, /<ConfirmUnassign /);
  });
});
