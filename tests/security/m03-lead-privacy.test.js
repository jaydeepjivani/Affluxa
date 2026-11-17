'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

describe('M03 lead privacy and affiliate isolation', () => {
  it('keeps leads.read off the affiliate role', () => {
    const src = fs.readFileSync(
      path.join(root, 'packages/shared/src/permissions.ts'),
      'utf8',
    );
    const affiliateBlock = src.match(
      /affiliate:\s*\[([\s\S]*?)\],/,
    );
    assert.ok(affiliateBlock);
    assert.doesNotMatch(affiliateBlock[1], /leads\.read/);
    assert.doesNotMatch(affiliateBlock[1], /leads\.manage/);
  });

  it('does not expose affiliate lead API routes', () => {
    const apiRoot = path.join(root, 'apps/admin/src/app/api');
    const walk = (dir, acc = []) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, acc);
        else acc.push(full);
      }
      return acc;
    };
    const files = walk(apiRoot).map((f) =>
      path.relative(apiRoot, f).replace(/\\/g, '/'),
    );
    const affiliateLead = files.filter(
      (f) => /affiliate/i.test(f) && /lead/i.test(f),
    );
    assert.deepEqual(affiliateLead, []);
    assert.ok(files.some((f) => f.startsWith('leads/')));
  });

  it('affiliate nav still excludes leads', () => {
    const nav = fs.readFileSync(
      path.join(root, 'packages/ui/src/nav.ts'),
      'utf8',
    );
    const affiliateNav = nav.match(/AFFILIATE_NAV = \[([\s\S]*?)\] as const/);
    assert.ok(affiliateNav);
    assert.doesNotMatch(affiliateNav[1], /lead/i);
  });
});
