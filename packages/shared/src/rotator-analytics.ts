/** M04.7 — Rotator analytics reconciliation helpers. */

export type RotatorClickStat = {
  destination_id: string;
  is_fallback: boolean;
  clicks: number;
};

export type RotatorConversionStat = {
  destination_id: string;
  accepted: number;
  sold: number;
};

export type RotatorDestinationAnalytics = {
  destination_id: string;
  label: string;
  is_fallback: boolean;
  weight: number;
  daily_cap: number | null;
  clicks: number;
  accepted: number;
  sold: number;
  conversion_rate: number | null;
  caps_remaining: number | null;
  actual_share: number | null;
};

export type RotatorAnalyticsSummary = {
  rotator_id: string;
  business_date: string;
  timezone: string;
  total_clicks: number;
  total_accepted: number;
  total_sold: number;
  fallback_clicks: number;
  conversion_rate: number | null;
  destinations: RotatorDestinationAnalytics[];
};

export function conversionRate(
  accepted: number,
  clicks: number,
): number | null {
  if (clicks <= 0) return null;
  return accepted / clicks;
}

export function capsRemaining(
  dailyCap: number | null,
  accepted: number,
): number | null {
  if (dailyCap == null) return null;
  return Math.max(0, dailyCap - accepted);
}

export function buildRotatorAnalytics(input: {
  rotator_id: string;
  business_date: string;
  timezone: string;
  destinations: Array<{
    id: string;
    label: string;
    is_fallback: boolean;
    weight: number;
    daily_cap: number | null;
  }>;
  clicks: RotatorClickStat[];
  conversions: RotatorConversionStat[];
}): RotatorAnalyticsSummary {
  const clickMap = new Map(input.clicks.map((c) => [c.destination_id, c]));
  const convMap = new Map(
    input.conversions.map((c) => [c.destination_id, c]),
  );

  let total_clicks = 0;
  let total_accepted = 0;
  let total_sold = 0;
  let fallback_clicks = 0;

  const destinations: RotatorDestinationAnalytics[] = input.destinations.map(
    (dest) => {
      const click = clickMap.get(dest.id);
      const conv = convMap.get(dest.id);
      const clicks = click?.clicks ?? 0;
      const accepted = conv?.accepted ?? 0;
      const sold = conv?.sold ?? 0;
      total_clicks += clicks;
      total_accepted += accepted;
      total_sold += sold;
      if (dest.is_fallback) fallback_clicks += clicks;
      return {
        destination_id: dest.id,
        label: dest.label,
        is_fallback: dest.is_fallback,
        weight: dest.weight,
        daily_cap: dest.daily_cap,
        clicks,
        accepted,
        sold,
        conversion_rate: conversionRate(accepted, clicks),
        caps_remaining: dest.is_fallback
          ? null
          : capsRemaining(dest.daily_cap, accepted),
        actual_share: null,
      };
    },
  );

  const regularClicks = Math.max(1, total_clicks - fallback_clicks);
  for (const dest of destinations) {
    if (dest.is_fallback) {
      dest.actual_share = null;
    } else {
      dest.actual_share = dest.clicks / regularClicks;
    }
  }

  return {
    rotator_id: input.rotator_id,
    business_date: input.business_date,
    timezone: input.timezone,
    total_clicks,
    total_accepted,
    total_sold,
    fallback_clicks,
    conversion_rate: conversionRate(total_accepted, total_clicks),
    destinations,
  };
}

/** True when destination click totals equal sum of per-destination rows. */
export function analyticsReconciles(
  summary: RotatorAnalyticsSummary,
): boolean {
  const clickSum = summary.destinations.reduce((s, d) => s + d.clicks, 0);
  const acceptedSum = summary.destinations.reduce((s, d) => s + d.accepted, 0);
  const soldSum = summary.destinations.reduce((s, d) => s + d.sold, 0);
  const fallbackSum = summary.destinations
    .filter((d) => d.is_fallback)
    .reduce((s, d) => s + d.clicks, 0);
  return (
    clickSum === summary.total_clicks &&
    acceptedSum === summary.total_accepted &&
    soldSum === summary.total_sold &&
    fallbackSum === summary.fallback_clicks
  );
}
