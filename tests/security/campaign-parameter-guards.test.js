'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

describe('M02.5 parameter reserved-key guards', () => {
  it('ships reserved/internal key protection helpers', () => {
    const source = fs.readFileSync(
      path.join(root, 'packages/shared/src/campaign-parameters.ts'),
      'utf8',
    );
    assert.match(source, /isReservedInternalKey/);
    assert.match(source, /RESERVED_INTERNAL_KEYS/);
    assert.match(source, /protected fields/);
  });

  it('requires campaigns.manage on parameter APIs', () => {
    for (const route of [
      'apps/admin/src/app/api/campaign-parameter-profiles/route.ts',
      'apps/admin/src/app/api/campaign-parameter-mappings/route.ts',
    ]) {
      const content = fs.readFileSync(path.join(root, route), 'utf8');
      assert.match(content, /campaigns\.manage/);
    }
  });
});
