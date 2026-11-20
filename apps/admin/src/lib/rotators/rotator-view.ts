import {
  isFallbackUsable,
  isRegularDestinationEligible,
  selectSmoothWeightedDestination,
  type RotatorDestinationRecord,
  type SelectionCandidate,
} from '@affluxa/shared';

/** Pure helpers for the /rotators screens (safe for client components). */

export const ROTATOR_STATUS_TONE: Record<string, string> = {
  active: 'tone-active',
  paused: 'tone-paused',
  draft: 'tone-draft',
  archived: 'tone-archived',
};

export const DESTINATION_STATUS_TONE: Record<string, string> = {
  active: 'tone-active',
  paused: 'tone-paused',
};

export const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

type Dest = Pick<
  RotatorDestinationRecord,
  'id' | 'label' | 'weight' | 'daily_cap' | 'status' | 'is_fallback' | 'current_weight' | 'destination_url' | 'landing_page_id'
>;

/** Target share of regular traffic for each active regular destination (by weight). */
export function targetShares(destinations: Dest[]): Map<string, number> {
  const regular = destinations.filter((d) => !d.is_fallback && d.status === 'active' && d.weight > 0);
  const total = regular.reduce((sum, d) => sum + d.weight, 0);
  return new Map(regular.map((d) => [d.id, total ? d.weight / total : 0]));
}

export function percent(value: number | null | undefined, digits = 0): string {
  return value == null ? '—' : `${(value * 100).toFixed(digits)}%`;
}

export type RotatorWarning = { tone: 'bad' | 'warn'; title: string; detail: string };

/**
 * Configuration problems that affect routing, using the same eligibility rules as
 * the /r/ endpoint. `accepted` is today's accepted leads per destination id.
 */
export function rotatorWarnings(
  rotator: { status: string; slug: string },
  destinations: Dest[],
  accepted: Map<string, number> | null,
): RotatorWarning[] {
  const warnings: RotatorWarning[] = [];
  if (rotator.status !== 'active') {
    warnings.push({
      tone: 'warn',
      title: `Not routing (${rotator.status})`,
      detail: `Only active rotators route clicks; /r/${rotator.slug} won't redirect until it's activated.`,
    });
  }
  if (!destinations.length) return warnings;
  const caps = accepted ?? new Map<string, number>();
  const regular = destinations.filter((d) => !d.is_fallback);
  const eligible = regular.filter((d) => isRegularDestinationEligible(d as SelectionCandidate, caps));
  const fallback = destinations.find((d) => d.is_fallback);
  if (!fallback) {
    warnings.push({
      tone: 'warn',
      title: 'No fallback',
      detail: 'When every regular destination is capped or paused, clicks have nowhere to go.',
    });
  } else if (!isFallbackUsable(fallback as SelectionCandidate)) {
    warnings.push({ tone: 'warn', title: 'Fallback paused', detail: `${fallback.label} is paused, so it can't take over when caps run out.` });
  }
  if (!eligible.length) {
    const usable = fallback && isFallbackUsable(fallback as SelectionCandidate);
    warnings.push({
      tone: usable ? 'warn' : 'bad',
      title: regular.length ? 'No eligible regular destination' : 'No regular destinations',
      detail: usable
        ? 'Every regular destination is paused or capped today; the fallback takes all traffic.'
        : 'Every regular destination is paused or capped today and there is no usable fallback, so clicks fail.',
    });
  }
  return warnings;
}

export type SimulatedClick = { n: number; id: string; label: string; fallback: boolean };

/**
 * The next `count` routing decisions with smooth weighted round robin — the same
 * selection the /r/ endpoint uses — starting from the stored current weights.
 * Accepted-lead caps are held at today's counts (clicks don't consume caps).
 */
export function simulateRouting(
  destinations: Dest[],
  accepted: Map<string, number>,
  count = 12,
): { ok: true; clicks: SimulatedClick[] } | { ok: false; error: string } {
  const clicks: SimulatedClick[] = [];
  let weights: Record<string, number> | undefined;
  for (let n = 1; n <= count; n++) {
    const result = selectSmoothWeightedDestination(destinations as SelectionCandidate[], accepted, weights);
    if (!result.ok) return { ok: false, error: result.detail };
    weights = result.current_weights;
    clicks.push({ n, id: result.destination.id, label: result.destination.label, fallback: result.used_fallback });
  }
  return { ok: true, clicks };
}

/** Time of day in a timezone (e.g. "14:05"), or null for an invalid zone. */
export function localTime(iso: string, timezone: string): string | null {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  } catch {
    return null;
  }
}

/** All IANA timezones the runtime knows (for the timezone picker). */
export function timezoneOptions(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  try {
    const zones = intl.supportedValuesOf?.('timeZone') ?? [];
    return zones.includes('UTC') ? zones : ['UTC', ...zones];
  } catch {
    return ['UTC'];
  }
}
