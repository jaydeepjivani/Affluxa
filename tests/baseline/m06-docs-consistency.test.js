'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

describe('M06 docs consistency', () => {
  it('ships WhatsApp runbook and module spec alignment', () => {
    const runbook = fs.readFileSync(
      path.join(root, 'docs/baseline/WHATSAPP.md'),
      'utf8',
    );
    const moduleSpec = fs.readFileSync(
      path.join(root, 'docs/modules/M06-WhatsApp-Notification-System.md'),
      'utf8',
    );
    assert.match(runbook, /ADR-008/);
    assert.match(runbook, /dead_letter/);
    assert.match(moduleSpec, /M06\.1/);
    assert.match(moduleSpec, /M06\.8/);
  });

  it('records M06 ADRs in the decision log', () => {
    const log = fs.readFileSync(
      path.join(root, 'docs/DECISION_LOG.md'),
      'utf8',
    );
    assert.match(log, /ADR-031/);
    assert.match(log, /ADR-032/);
    assert.match(log, /ADR-033/);
  });
});
