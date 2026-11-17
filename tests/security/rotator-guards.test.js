'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

describe('M04.8 rotator security guards', () => {
  it('keeps rotator admin APIs permissioned and redirect https-only', () => {
    const api = fs.readFileSync(
      path.join(root, 'apps/admin/src/app/api/rotators/route.ts'),
      'utf8',
    );
    assert.match(api, /rotators\.manage/);

    const redirect = fs.readFileSync(
      path.join(root, 'apps/admin/src/app/r/[slug]/route.ts'),
      'utf8',
    );
    assert.match(redirect, /resolvePublicRedirect/);
    assert.match(redirect, /Cache-Control/);

    const service = fs.readFileSync(
      path.join(root, 'apps/admin/src/lib/rotators/rotator-service.ts'),
      'utf8',
    );
    assert.match(service, /Unsafe redirect blocked/);
    assert.match(service, /https:/);

    const middleware = fs.readFileSync(
      path.join(root, 'apps/admin/src/lib/supabase/middleware.ts'),
      'utf8',
    );
    assert.match(middleware, /'\/r'/);
  });

  it('denies affiliates rotator configuration permission in shared model', () => {
    const permissions = fs.readFileSync(
      path.join(root, 'packages/shared/src/permissions.ts'),
      'utf8',
    );
    assert.match(permissions, /'rotators\.manage'/);
    // Affiliate portal self-service perms are allowed; rotator admin is not.
    assert.match(permissions, /affiliate:\s*\[[\s\S]*?affiliate\.dashboard\.read/);
    const affiliateBlock = permissions.match(
      /affiliate:\s*\[([\s\S]*?)\],\n\};/,
    );
    assert.ok(affiliateBlock, 'expected affiliate permission block');
    assert.doesNotMatch(affiliateBlock[1], /rotators\.manage/);
    assert.doesNotMatch(affiliateBlock[1], /leads\.(read|manage)/);
  });
});
