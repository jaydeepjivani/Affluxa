'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function exists(rel) {
  return fs.existsSync(path.join(root, rel));
}

describe('AFFLUXA baseline documentation kit', () => {
  it('keeps required top-level docs present', () => {
    const required = [
      'README.md',
      'project-index.json',
      'docs/00_MASTER_PRODUCT_SPEC.md',
      'docs/01_ARCHITECTURE.md',
      'docs/02_ROADMAP.md',
      'docs/03_DATA_SECURITY.md',
      'docs/04_API_CI4_CONTRACT.md',
      'docs/05_UI_METRICS.md',
      'docs/06_TESTING_OPERATIONS.md',
      'docs/07_GITHUB_WORKFLOW.md',
      'docs/DECISION_LOG.md',
      'docs/baseline/ARCHITECTURE_BASELINE.md',
      'docs/baseline/SETUP_REPORT.md',
      'docs/baseline/RISKS_AND_OPEN_QUESTIONS.md',
      'tracking/IMPLEMENTATION_TRACKER.md',
      'tracking/MODULE_STATUS.md',
      'tracking/PR_LOG.md',
      'tracking/BLOCKERS.md',
      'prompts/Execute-Module.md',
    ];

    for (const file of required) {
      assert.ok(exists(file), `missing required file: ${file}`);
    }
  });

  it('aligns project-index module tasks with module files and tracker rows', () => {
    const index = JSON.parse(read('project-index.json'));
    assert.equal(index.project, 'AFFLUXA');
    assert.ok(index.modules, 'modules map required');

    const tracker = read('tracking/IMPLEMENTATION_TRACKER.md');
    const moduleIds = Object.keys(index.modules);
    assert.deepEqual(moduleIds, [
      'M01',
      'M02',
      'M03',
      'M04',
      'M05',
      'M06',
      'M07',
      'M08',
      'M09',
    ]);

    for (const [moduleId, moduleDef] of Object.entries(index.modules)) {
      assert.ok(exists(moduleDef.file), `module file missing for ${moduleId}: ${moduleDef.file}`);
      assert.ok(Array.isArray(moduleDef.tasks) && moduleDef.tasks.length > 0);

      for (const task of moduleDef.tasks) {
        assert.match(task.id, new RegExp(`^${moduleId}\\.\\d+$`));
        assert.ok(task.name, `task name required for ${task.id}`);
        assert.ok(
          tracker.includes(task.id),
          `tracker missing task row for ${task.id}`,
        );
      }
    }
  });

  it('records approved security invariants in decision log', () => {
    const decisions = read('docs/DECISION_LOG.md');
    for (const adr of [
      'ADR-001',
      'ADR-002',
      'ADR-004',
      'ADR-007',
      'ADR-008',
      'ADR-009',
      'ADR-010',
      'ADR-012',
    ]) {
      assert.ok(decisions.includes(adr), `decision log missing ${adr}`);
    }
  });

  it('documents that privileged secrets must not reach clients', () => {
    const baseline = read('docs/baseline/ARCHITECTURE_BASELINE.md');
    assert.match(baseline, /service role/i);
    assert.match(baseline, /never expose to clients/i);

    const setup = read('docs/baseline/SETUP_REPORT.md');
    assert.match(setup, /SUPABASE_SERVICE_ROLE_KEY/);
    assert.match(setup, /\*\*No\*\*/);
  });

  it('records discovery that application source is absent and lists open risks', () => {
    const setup = read('docs/baseline/SETUP_REPORT.md');
    assert.match(setup, /Absent/i);

    const risks = read('docs/baseline/RISKS_AND_OPEN_QUESTIONS.md');
    assert.match(risks, /R-002/);
    assert.match(risks, /Supabase/);
  });
});
