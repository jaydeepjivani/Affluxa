'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

describe('M09 documentation consistency', () => {
  it('ships OpenAPI contract, outbox SDK guide, runbook and CI4 examples', () => {
    assert.ok(fs.existsSync(path.join(root, 'docs/contracts/openapi-v1-integration.yaml')));
    assert.ok(fs.existsSync(path.join(root, 'docs/integration/CI4_OUTBOX_SDK.md')));
    assert.ok(fs.existsSync(path.join(root, 'docs/integration/M09_RUNBOOK.md')));
    assert.ok(fs.existsSync(path.join(root, 'examples/ci4-outbox/schema.sql')));
    assert.ok(fs.existsSync(path.join(root, 'examples/ci4-outbox/OutboxWriter.php')));
    assert.ok(fs.existsSync(path.join(root, 'examples/ci4-outbox/OutboxWorker.php')));
  });

  it('OpenAPI covers health, leads, patch, events and request lookup', () => {
    const spec = fs.readFileSync(
      path.join(root, 'docs/contracts/openapi-v1-integration.yaml'),
      'utf8',
    );
    assert.match(spec, /\/health/);
    assert.match(spec, /\/leads/);
    assert.match(spec, /\/lead-events/);
    assert.match(spec, /\/requests\/\{request_id\}/);
    assert.match(spec, /X-Signature/);
  });

  it('outbox guidance states AFFLUXA outage must not block CI4', () => {
    const guide = fs.readFileSync(
      path.join(root, 'docs/integration/CI4_OUTBOX_SDK.md'),
      'utf8',
    );
    assert.match(guide, /without blocking/i);
    assert.match(guide, /Never roll back CI4/i);
    assert.match(guide, /dead-letter/i);
  });
});
