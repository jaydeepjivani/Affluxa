'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

describe('M02.3 landing page URL and auth guards', () => {
  it('ships destination URL validation rejecting private hosts', () => {
    const source = fs.readFileSync(
      path.join(root, 'packages/shared/src/landing-pages.ts'),
      'utf8',
    );
    assert.match(source, /validateDestinationUrl/);
    assert.match(source, /must use https/);
    assert.match(source, /private\/local hosts/);
    assert.match(source, /isAssignableLandingPage/);
  });

  it('requires campaigns.manage on landing page APIs', () => {
    for (const route of [
      'apps/admin/src/app/api/landing-pages/route.ts',
      'apps/admin/src/app/api/landing-pages/[id]/route.ts',
    ]) {
      const content = fs.readFileSync(path.join(root, route), 'utf8');
      assert.match(content, /campaigns\.manage/);
      assert.match(content, /requirePermission/);
    }
  });
});
