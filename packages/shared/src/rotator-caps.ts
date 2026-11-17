/** M04.5 — Global accepted-lead cap accounting (idempotent, concurrency-safe in-memory). */

import { businessDateForTimezone } from './rotators';

export type CapIncrementInput = {
  integration_id: string;
  external_lead_id: string;
  event_id: string;
  event_type: string;
  rotator_id: string;
  destination_id: string;
  click_id?: string | null;
  is_fallback?: boolean;
  occurred_at: string;
  timezone: string;
};

export type CapIncrementResult =
  | 'counted'
  | 'duplicate'
  | 'skipped'
  | 'rejected'
  | 'cap_full';

export type DailyCapCounter = {
  rotator_id: string;
  destination_id: string;
  business_date: string;
  accepted_count: number;
  fallback_click_count: number;
};

export type AcceptedConversionRecord = {
  integration_id: string;
  external_lead_id: string;
  event_id: string;
  rotator_id: string;
  destination_id: string;
  click_id: string | null;
  business_date: string;
  is_fallback: boolean;
  counted_at: string;
};

/**
 * In-memory atomic cap ledger for local/CI and unit concurrency tests.
 * Mirrors SQL semantics of reserve_rotator_accepted_conversion + daily counters.
 */
export class RotatorCapLedger {
  private readonly byLead = new Map<string, AcceptedConversionRecord>();
  private readonly byEvent = new Map<string, AcceptedConversionRecord>();
  private readonly daily = new Map<string, DailyCapCounter>();
  private readonly locks = new Map<string, Promise<void>>();

  private dailyKey(
    rotatorId: string,
    destinationId: string,
    businessDate: string,
  ): string {
    return `${rotatorId}:${destinationId}:${businessDate}`;
  }

  private async withLock<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
    const prev = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.locks.set(
      key,
      prev.then(() => gate),
    );
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(key) === gate) this.locks.delete(key);
    }
  }

  getAcceptedCount(
    rotatorId: string,
    destinationId: string,
    businessDate: string,
  ): number {
    return (
      this.daily.get(this.dailyKey(rotatorId, destinationId, businessDate))
        ?.accepted_count ?? 0
    );
  }

  getDailyCounters(): DailyCapCounter[] {
    return [...this.daily.values()];
  }

  getConversions(): AcceptedConversionRecord[] {
    return [...this.byLead.values()];
  }

  /**
   * Count only accepted events. Sold/rejected/filtered do not increment.
   * Fallback destinations receive no regular-cap credit.
   * Duplicate lead or event returns duplicate without side effects.
   */
  async applyAcceptedEvent(
    input: CapIncrementInput,
    options?: { destinationDailyCap?: number | null },
  ): Promise<CapIncrementResult> {
    const eventType = String(input.event_type ?? '').toLowerCase();
    if (eventType !== 'lead.accepted' && eventType !== 'accepted') {
      if (
        eventType === 'lead.sold' ||
        eventType === 'sold' ||
        eventType === 'lead.filtered' ||
        eventType === 'lead.rejected' ||
        eventType === 'rejected'
      ) {
        return 'rejected';
      }
      return 'skipped';
    }

    if (!input.rotator_id || !input.destination_id) return 'skipped';
    if (input.is_fallback) return 'skipped';

    const leadKey = `${input.integration_id}:${input.external_lead_id}`;
    const eventKey = `${input.integration_id}:${input.event_id}`;
    const businessDate = businessDateForTimezone(
      input.occurred_at,
      input.timezone,
    );
    const counterKey = this.dailyKey(
      input.rotator_id,
      input.destination_id,
      businessDate,
    );

    return this.withLock(counterKey, async () => {
      if (this.byLead.has(leadKey) || this.byEvent.has(eventKey)) {
        return 'duplicate';
      }

      const cap = options?.destinationDailyCap;
      const current = this.daily.get(counterKey);
      const accepted = current?.accepted_count ?? 0;
      if (cap != null && accepted >= cap) {
        return 'cap_full';
      }

      const record: AcceptedConversionRecord = {
        integration_id: input.integration_id,
        external_lead_id: input.external_lead_id,
        event_id: input.event_id,
        rotator_id: input.rotator_id,
        destination_id: input.destination_id,
        click_id: input.click_id ?? null,
        business_date: businessDate,
        is_fallback: false,
        counted_at: new Date().toISOString(),
      };
      this.byLead.set(leadKey, record);
      this.byEvent.set(eventKey, record);

      const next: DailyCapCounter = {
        rotator_id: input.rotator_id,
        destination_id: input.destination_id,
        business_date: businessDate,
        accepted_count: accepted + 1,
        fallback_click_count: current?.fallback_click_count ?? 0,
      };
      this.daily.set(counterKey, next);
      return 'counted';
    });
  }

  recordFallbackClick(
    rotatorId: string,
    destinationId: string,
    businessDate: string,
  ): void {
    const key = this.dailyKey(rotatorId, destinationId, businessDate);
    const current = this.daily.get(key);
    this.daily.set(key, {
      rotator_id: rotatorId,
      destination_id: destinationId,
      business_date: businessDate,
      accepted_count: current?.accepted_count ?? 0,
      fallback_click_count: (current?.fallback_click_count ?? 0) + 1,
    });
  }
}

export function eventIncrementsRotatorCap(eventType: string): boolean {
  const normalized = String(eventType ?? '').toLowerCase();
  return normalized === 'lead.accepted' || normalized === 'accepted';
}
