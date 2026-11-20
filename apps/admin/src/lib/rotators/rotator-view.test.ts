import { describe, expect, it } from 'vitest';
import { destinationPayloadFromForm, rotatorPayloadFromForm } from './rotator-payload';
import { localTime, percent, rotatorWarnings, simulateRouting, targetShares } from './rotator-view';

const d = (id: string, over: Record<string, unknown> = {}) =>
  ({
    id,
    label: id.toUpperCase(),
    weight: 1,
    daily_cap: null,
    status: 'active',
    is_fallback: false,
    current_weight: 0,
    destination_url: 'https://x.example',
    landing_page_id: 'lp',
    ...over,
  }) as never;

describe('rotator view helpers', () => {
  it('computes target shares over active regular destinations', () => {
    const shares = targetShares([d('a', { weight: 3 }), d('b', { weight: 1 }), d('c', { status: 'paused' }), d('f', { is_fallback: true })]);
    expect(shares.get('a')).toBe(0.75);
    expect(shares.get('b')).toBe(0.25);
    expect(shares.has('c')).toBe(false);
    expect(shares.has('f')).toBe(false);
    expect(percent(0.255, 1)).toBe('25.5%');
    expect(percent(null)).toBe('—');
  });

  it('simulates smooth weighted round robin and falls back when capped', () => {
    const run = simulateRouting([d('a', { weight: 2 }), d('b', { weight: 1 })], new Map(), 6);
    expect(run.ok && run.clicks.map((c) => c.id)).toEqual(['a', 'b', 'a', 'a', 'b', 'a']);
    const capped = simulateRouting([d('a', { daily_cap: 1 }), d('f', { is_fallback: true })], new Map([['a', 1]]), 2);
    expect(capped.ok && capped.clicks.every((c) => c.fallback && c.id === 'f')).toBe(true);
    expect(simulateRouting([d('a', { status: 'paused' })], new Map(), 1).ok).toBe(false);
  });

  it('warns about routing problems', () => {
    const titles = (status: string, dests: never[], acc: Map<string, number> | null = null) =>
      rotatorWarnings({ status, slug: 's' }, dests, acc).map((w) => w.title);
    expect(titles('paused', [])).toEqual(['Not routing (paused)']);
    expect(titles('active', [d('a')])).toEqual(['No fallback']);
    expect(titles('active', [d('a', { daily_cap: 1 }), d('f', { is_fallback: true })], new Map([['a', 1]]))).toEqual(['No eligible regular destination']);
    expect(titles('active', [d('a'), d('f', { is_fallback: true, status: 'paused' })])).toEqual(['Fallback paused']);
    expect(localTime('2026-11-20T10:00:00Z', 'Europe/Amsterdam')).toBe('11:00');
    expect(localTime('2026-11-20T10:00:00Z', 'Nope/Zone')).toBeNull();
  });

  it('maps forms to the same payloads as before', () => {
    const rf = new FormData();
    rf.set('name', 'N');
    rf.set('campaign_ids', ' a, ,b ');
    expect(rotatorPayloadFromForm(rf)).toEqual({ name: 'N', slug: '', status: 'draft', timezone: 'UTC', notes: '', campaign_ids: ['a', 'b'] });
    const df = new FormData();
    df.set('rotator_id', 'r');
    df.set('daily_cap', '5');
    df.set('is_fallback', '1');
    expect(destinationPayloadFromForm(df)).toMatchObject({ rotator_id: 'r', weight: 1, daily_cap: 5, status: 'active', is_fallback: true, sort_order: 0 });
  });
});
