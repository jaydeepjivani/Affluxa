import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const sql = readFileSync(
  new URL('../../supabase/migrations/20261216120000_lead_payout_latest.sql', import.meta.url),
  'utf8',
);

test('settlement sums the latest payout row per lead', () => {
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.sum_affiliate_payout_for_period/);
  assert.match(sql, /DISTINCT ON \(h\.lead_id\)/);
  assert.match(sql, /ORDER BY h\.lead_id, h\.occurred_at DESC, h\.received_at DESC/);
  assert.match(sql, /l\.deleted_at IS NULL/);
});
