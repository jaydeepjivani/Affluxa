/** M04.3/M04.4/M04.6 — Weighted selection, eligibility and fallback. */

import type { RotatorDestinationRecord } from './rotators';

export type DestinationCapSnapshot = {
  destination_id: string;
  accepted_count: number;
};

export type SelectionCandidate = Pick<
  RotatorDestinationRecord,
  | 'id'
  | 'weight'
  | 'daily_cap'
  | 'status'
  | 'is_fallback'
  | 'current_weight'
  | 'destination_url'
  | 'landing_page_id'
  | 'label'
  | 'short_code'
>;

export type SelectionResult =
  | {
      ok: true;
      destination: SelectionCandidate;
      used_fallback: boolean;
      current_weights: Record<string, number>;
    }
  | {
      ok: false;
      error: 'no_eligible_destination' | 'rotator_inactive' | 'unavailable';
      detail: string;
    };

export function isDestinationCapped(
  destination: Pick<SelectionCandidate, 'id' | 'daily_cap' | 'is_fallback'>,
  caps: Map<string, number> | DestinationCapSnapshot[],
): boolean {
  if (destination.is_fallback) return false;
  if (destination.daily_cap == null) return false;
  const count =
    caps instanceof Map
      ? (caps.get(destination.id) ?? 0)
      : (caps.find((c) => c.destination_id === destination.id)?.accepted_count ??
        0);
  return count >= destination.daily_cap;
}

export function isRegularDestinationEligible(
  destination: SelectionCandidate,
  caps: Map<string, number> | DestinationCapSnapshot[],
): boolean {
  if (destination.is_fallback) return false;
  if (destination.status !== 'active') return false;
  if (!destination.destination_url) return false;
  if (isDestinationCapped(destination, caps)) return false;
  return destination.weight > 0;
}

export function isFallbackUsable(destination: SelectionCandidate): boolean {
  return (
    destination.is_fallback &&
    destination.status === 'active' &&
    Boolean(destination.destination_url) &&
    destination.weight > 0
  );
}

/**
 * Smooth Weighted Round Robin (Nginx-style) among eligible regular destinations.
 * Mutates a copy of current_weight map; caller persists returned weights.
 */
export function selectSmoothWeightedDestination(
  destinations: SelectionCandidate[],
  caps: Map<string, number> | DestinationCapSnapshot[],
  priorWeights?: Record<string, number>,
): SelectionResult {
  const eligible = destinations.filter((d) =>
    isRegularDestinationEligible(d, caps),
  );

  if (eligible.length > 0) {
    const weights: Record<string, number> = {};
    for (const dest of destinations) {
      weights[dest.id] =
        priorWeights?.[dest.id] ?? dest.current_weight ?? 0;
    }

    let totalWeight = 0;
    let selected: SelectionCandidate | null = null;
    for (const dest of eligible) {
      totalWeight += dest.weight;
      weights[dest.id] = (weights[dest.id] ?? 0) + dest.weight;
      if (
        !selected ||
        weights[dest.id] > (weights[selected.id] ?? 0) ||
        (weights[dest.id] === (weights[selected.id] ?? 0) &&
          dest.id.localeCompare(selected.id) < 0)
      ) {
        selected = dest;
      }
    }

    if (!selected || totalWeight <= 0) {
      return {
        ok: false,
        error: 'no_eligible_destination',
        detail: 'No eligible destinations after weight normalization.',
      };
    }

    weights[selected.id] = (weights[selected.id] ?? 0) - totalWeight;
    return {
      ok: true,
      destination: selected,
      used_fallback: false,
      current_weights: weights,
    };
  }

  const fallback = destinations.find((d) => isFallbackUsable(d));
  if (fallback) {
    const weights: Record<string, number> = {};
    for (const dest of destinations) {
      weights[dest.id] =
        priorWeights?.[dest.id] ?? dest.current_weight ?? 0;
    }
    return {
      ok: true,
      destination: fallback,
      used_fallback: true,
      current_weights: weights,
    };
  }

  return {
    ok: false,
    error: 'unavailable',
    detail:
      'All regular destinations are ineligible and no usable fallback is configured.',
  };
}

/** Approximate distribution check helper for tests under load. */
export function distributionRatios(
  counts: Record<string, number>,
): Record<string, number> {
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  if (total === 0) return {};
  const ratios: Record<string, number> = {};
  for (const [id, count] of Object.entries(counts)) {
    ratios[id] = count / total;
  }
  return ratios;
}
