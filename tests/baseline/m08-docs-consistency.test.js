'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('M08 docs consistency', () => {
  it('keeps metric docs aligned with catalog and analytics baseline', () => {
    const metrics = read('docs/05_UI_METRICS.md');
    const baseline = read('docs/baseline/ANALYTICS.md');
    const decisions = read('docs/DECISION_LOG.md');
    assert.match(metrics, /sold \/ accepted/);
    assert.match(metrics, /reporting-metrics/);
    assert.match(baseline, /SCHEDULED_REPORTS_APPROVED/);
    assert.match(baseline, /reports\.read/);
    assert.match(decisions, /ADR-038/);
    assert.match(decisions, /ADR-040/);
    assert.match(decisions, /ADR-041/);
  });
});
