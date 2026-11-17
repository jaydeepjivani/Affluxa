import { describe, expect, it } from 'vitest';
import {
  distributionRatios,
  isDestinationCapped,
  selectSmoothWeightedDestination,
  type SelectionCandidate,
} from './rotator-selection';

function dest(
  partial: Partial<SelectionCandidate> & { id: string; weight: number },
): SelectionCandidate {
  return {
    landing_page_id: 'lp',
    label: partial.id,
    daily_cap: null,
    status: 'active',
    is_fallback: false,
    current_weight: 0,
    destination_url: `https://land.example.com/${partial.id}`,
    ...partial,
  };
}

describe('M04.4/M04.6 weighted selection and fallback', () => {
  it('never selects capped or paused destinations', () => {
    const destinations = [
      dest({ id: 'a', weight: 50, daily_cap: 1 }),
      dest({ id: 'b', weight: 50, status: 'paused' }),
      dest({ id: 'c', weight: 10 }),
    ];
    const caps = new Map([['a', 1]]);
    expect(isDestinationCapped(destinations[0], caps)).toBe(true);
    const selected = selectSmoothWeightedDestination(destinations, caps);
    expect(selected.ok).toBe(true);
    if (selected.ok) {
      expect(selected.destination.id).toBe('c');
      expect(selected.used_fallback).toBe(false);
    }
  });

  it('approximates configured weights under load', () => {
    const destinations = [
      dest({ id: 'a', weight: 70 }),
      dest({ id: 'b', weight: 30 }),
    ];
    const counts: Record<string, number> = { a: 0, b: 0 };
    let weights: Record<string, number> = { a: 0, b: 0 };
    for (let i = 0; i < 1000; i += 1) {
      const selected = selectSmoothWeightedDestination(
        destinations,
        new Map(),
        weights,
      );
      expect(selected.ok).toBe(true);
      if (!selected.ok) return;
      counts[selected.destination.id] += 1;
      weights = selected.current_weights;
    }
    const ratios = distributionRatios(counts);
    expect(ratios.a).toBeGreaterThan(0.65);
    expect(ratios.a).toBeLessThan(0.75);
    expect(ratios.b).toBeGreaterThan(0.25);
    expect(ratios.b).toBeLessThan(0.35);
  });

  it('uses fallback when all regular destinations are capped', () => {
    const destinations = [
      dest({ id: 'a', weight: 10, daily_cap: 1 }),
      dest({ id: 'b', weight: 10, daily_cap: 1 }),
      dest({ id: 'fb', weight: 1, is_fallback: true }),
    ];
    const caps = new Map([
      ['a', 1],
      ['b', 1],
    ]);
    const selected = selectSmoothWeightedDestination(destinations, caps);
    expect(selected.ok).toBe(true);
    if (selected.ok) {
      expect(selected.used_fallback).toBe(true);
      expect(selected.destination.id).toBe('fb');
    }
  });

  it('returns controlled unavailable when fallback missing', () => {
    const destinations = [dest({ id: 'a', weight: 10, daily_cap: 1 })];
    const selected = selectSmoothWeightedDestination(
      destinations,
      new Map([['a', 1]]),
    );
    expect(selected.ok).toBe(false);
    if (!selected.ok) {
      expect(selected.error).toBe('unavailable');
    }
  });
});
