/** In-memory rotator runtime store (ADR-019 pattern) for local/CI without live DB. */

import { randomUUID } from 'node:crypto';
import {
  buildRotatorRedirectUrl,
  type DestinationParamMapping,
} from './rotator-macros';
import { RotatorCapLedger } from './rotator-caps';
import {
  selectSmoothWeightedDestination,
  type SelectionResult,
} from './rotator-selection';
import {
  assertSingleFallback,
  businessDateForTimezone,
  type RotatorCampaignAssignment,
  type RotatorDestinationParamRecord,
  type RotatorDestinationRecord,
  type RotatorDestinationWriteInput,
  type RotatorRecord,
  type RotatorWriteInput,
  validateRotatorDestinationWrite,
  validateRotatorWrite,
} from './rotators';
import { generateClickId } from './tracking-links';
import { isShortCode, mintShortCode } from './short-codes';
import {
  buildRotatorAnalytics,
  type RotatorAnalyticsSummary,
} from './rotator-analytics';

export type RotatorClickRecord = {
  id: string;
  click_id: string;
  rotator_id: string;
  destination_id: string;
  landing_page_id: string;
  campaign_id: string | null;
  affiliate_id: string | null;
  is_fallback: boolean;
  redirect_url: string;
  business_date: string;
  subid: string | null;
  subid1: string | null;
  subid2: string | null;
  subid3: string | null;
  source: string | null;
  user_agent: string | null;
  created_at: string;
  tracking_domain_id?: string | null;
  tracking_hostname?: string | null;
};

export class RotatorMemoryStore {
  readonly caps = new RotatorCapLedger();
  rotators = new Map<string, RotatorRecord>();
  destinations = new Map<string, RotatorDestinationRecord>();
  params = new Map<string, RotatorDestinationParamRecord[]>();
  campaigns = new Map<string, RotatorCampaignAssignment[]>();
  clicks: RotatorClickRecord[] = [];
  soldByDestination = new Map<string, number>();

  reset(): void {
    this.rotators.clear();
    this.destinations.clear();
    this.params.clear();
    this.campaigns.clear();
    this.clicks = [];
    this.soldByDestination.clear();
  }

  private takenCodes(): Array<string | null | undefined> {
    return [
      ...[...this.rotators.values()].map((row) => row.short_code),
      ...[...this.destinations.values()].map((row) => row.short_code),
    ];
  }

  createRotator(input: unknown, now = new Date().toISOString()): {
    ok: true;
    value: RotatorRecord;
  } | { ok: false; error: string } {
    const parsed = validateRotatorWrite(input);
    if (!parsed.ok) return parsed;
    for (const existing of this.rotators.values()) {
      if (existing.slug === parsed.value.slug) {
        return { ok: false, error: 'slug already exists.' };
      }
    }
    const record: RotatorRecord = {
      id: randomUUID(),
      name: parsed.value.name,
      slug: parsed.value.slug,
      status: parsed.value.status,
      timezone: parsed.value.timezone,
      notes: parsed.value.notes,
      short_code: mintShortCode(this.takenCodes()),
      created_at: now,
      updated_at: now,
    };
    this.rotators.set(record.id, record);
    this.campaigns.set(
      record.id,
      parsed.value.campaign_ids.map((campaign_id) => ({
        rotator_id: record.id,
        campaign_id,
        created_at: now,
      })),
    );
    return { ok: true, value: record };
  }

  updateRotator(
    id: string,
    input: unknown,
    now = new Date().toISOString(),
  ): { ok: true; value: RotatorRecord } | { ok: false; error: string } {
    const existing = this.rotators.get(id);
    if (!existing) return { ok: false, error: 'Rotator not found.' };
    const parsed = validateRotatorWrite(input);
    if (!parsed.ok) return parsed;
    for (const other of this.rotators.values()) {
      if (other.id !== id && other.slug === parsed.value.slug) {
        return { ok: false, error: 'slug already exists.' };
      }
    }
    const record: RotatorRecord = {
      ...existing,
      ...parsed.value,
      id,
      updated_at: now,
    };
    this.rotators.set(id, record);
    this.campaigns.set(
      id,
      parsed.value.campaign_ids.map((campaign_id) => ({
        rotator_id: id,
        campaign_id,
        created_at: now,
      })),
    );
    return { ok: true, value: record };
  }

  setStatus(
    id: string,
    status: RotatorRecord['status'],
    now = new Date().toISOString(),
  ): { ok: true; value: RotatorRecord } | { ok: false; error: string } {
    const existing = this.rotators.get(id);
    if (!existing) return { ok: false, error: 'Rotator not found.' };
    const record = { ...existing, status, updated_at: now };
    this.rotators.set(id, record);
    return { ok: true, value: record };
  }

  listRotators(): RotatorRecord[] {
    return [...this.rotators.values()].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }

  getRotator(id: string): RotatorRecord | null {
    return this.rotators.get(id) ?? null;
  }

  getRotatorBySlug(slug: string): RotatorRecord | null {
    return (
      [...this.rotators.values()].find((r) => r.slug === slug) ?? null
    );
  }

  addDestination(
    input: unknown,
    now = new Date().toISOString(),
  ): { ok: true; value: RotatorDestinationRecord } | { ok: false; error: string } {
    const parsed = validateRotatorDestinationWrite(input);
    if (!parsed.ok) return parsed;
    if (!this.rotators.has(parsed.value.rotator_id)) {
      return { ok: false, error: 'rotator_id does not exist.' };
    }
    const siblings = [...this.destinations.values()].filter(
      (d) => d.rotator_id === parsed.value.rotator_id,
    );
    const fallbackCheck = assertSingleFallback(siblings, {
      is_fallback: parsed.value.is_fallback,
    });
    if (!fallbackCheck.ok) return fallbackCheck;

    const record: RotatorDestinationRecord = {
      id: randomUUID(),
      ...parsed.value,
      current_weight: 0,
      short_code: mintShortCode(this.takenCodes()),
      created_at: now,
      updated_at: now,
    };
    this.destinations.set(record.id, record);
    this.params.set(record.id, []);
    return { ok: true, value: record };
  }

  updateDestination(
    id: string,
    input: unknown,
    now = new Date().toISOString(),
  ): { ok: true; value: RotatorDestinationRecord } | { ok: false; error: string } {
    const existing = this.destinations.get(id);
    if (!existing) return { ok: false, error: 'Destination not found.' };
    const parsed = validateRotatorDestinationWrite({
      ...(input as object),
      rotator_id: existing.rotator_id,
    });
    if (!parsed.ok) return parsed;
    const siblings = [...this.destinations.values()].filter(
      (d) => d.rotator_id === existing.rotator_id,
    );
    const fallbackCheck = assertSingleFallback(siblings, {
      id,
      is_fallback: parsed.value.is_fallback,
    });
    if (!fallbackCheck.ok) return fallbackCheck;
    const record: RotatorDestinationRecord = {
      ...existing,
      ...parsed.value,
      id,
      rotator_id: existing.rotator_id,
      updated_at: now,
    };
    this.destinations.set(id, record);
    return { ok: true, value: record };
  }

  listDestinations(rotatorId: string): RotatorDestinationRecord[] {
    return [...this.destinations.values()]
      .filter((d) => d.rotator_id === rotatorId)
      .sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label));
  }

  getDestination(destinationId: string): RotatorDestinationRecord | null {
    const row = this.destinations.get(destinationId);
    return row ? { ...row } : null;
  }

  listDestinationParams(destinationId: string): RotatorDestinationParamRecord[] {
    return [...(this.params.get(destinationId) ?? [])];
  }

  setDestinationParams(
    destinationId: string,
    mappings: DestinationParamMapping[],
  ): { ok: true; value: RotatorDestinationParamRecord[] } | { ok: false; error: string } {
    if (!this.destinations.has(destinationId)) {
      return { ok: false, error: 'Destination not found.' };
    }
    const rows: RotatorDestinationParamRecord[] = mappings.map((m, index) => ({
      id: randomUUID(),
      destination_id: destinationId,
      param_key: m.param_key,
      macro_template: m.macro_template,
      sort_order: index,
    }));
    this.params.set(destinationId, rows);
    return { ok: true, value: rows };
  }

  resolveRedirect(input: {
    slug: string;
    affiliate_id?: string | null;
    campaign_id?: string | null;
    subid?: string | null;
    subid1?: string | null;
    subid2?: string | null;
    subid3?: string | null;
    source?: string | null;
    user_agent?: string | null;
    now?: string;
    tracking_domain_id?: string | null;
    tracking_hostname?: string | null;
  }): SelectionResult & { click?: RotatorClickRecord; redirect_url?: string } {
    const now = input.now ?? new Date().toISOString();
    const rotator = this.getRotatorBySlug(input.slug);
    if (!rotator) {
      return {
        ok: false,
        error: 'unavailable',
        detail: 'Rotator not found.',
      };
    }
    if (rotator.status !== 'active') {
      return {
        ok: false,
        error: 'rotator_inactive',
        detail: `Rotator status is ${rotator.status}.`,
      };
    }

    const destinations = this.listDestinations(rotator.id);
    const businessDate = businessDateForTimezone(now, rotator.timezone);
    const caps = new Map<string, number>();
    for (const dest of destinations) {
      caps.set(
        dest.id,
        this.caps.getAcceptedCount(rotator.id, dest.id, businessDate),
      );
    }

    const priorWeights: Record<string, number> = {};
    for (const dest of destinations) {
      priorWeights[dest.id] = dest.current_weight;
    }

    const selected = selectSmoothWeightedDestination(
      destinations,
      caps,
      priorWeights,
    );
    if (!selected.ok) return selected;

    for (const dest of destinations) {
      const nextWeight = selected.current_weights[dest.id] ?? dest.current_weight;
      this.destinations.set(dest.id, {
        ...dest,
        current_weight: nextWeight,
        updated_at: now,
      });
    }

    const click_id = generateClickId();
    const chosen = this.destinations.get(selected.destination.id);
    const mappings = this.params.get(selected.destination.id) ?? [];
    const rendered = buildRotatorRedirectUrl(
      selected.destination.destination_url,
      mappings.map((m) => ({
        param_key: m.param_key,
        macro_template: m.macro_template,
      })),
      [],
      {
        affiliate_id: input.affiliate_id,
        campaign_id: input.campaign_id,
        affiliate_code: isShortCode(input.affiliate_id) ? input.affiliate_id : null,
        campaign_code: isShortCode(input.campaign_id) ? input.campaign_id : null,
        rotator_id: rotator.id,
        rotator_code: rotator.short_code,
        click_id,
        subid: input.subid,
        subid1: input.subid1,
        subid2: input.subid2,
        subid3: input.subid3,
        source: input.source,
        destination_id: selected.destination.id,
        destination_code: chosen?.short_code,
        landing_page_id: selected.destination.landing_page_id,
        timestamp: now,
      },
    );
    if (!rendered.ok) {
      return {
        ok: false,
        error: 'unavailable',
        detail: rendered.error,
      };
    }

    if (selected.used_fallback) {
      this.caps.recordFallbackClick(
        rotator.id,
        selected.destination.id,
        businessDate,
      );
    }

    const click: RotatorClickRecord = {
      id: randomUUID(),
      click_id,
      rotator_id: rotator.id,
      destination_id: selected.destination.id,
      landing_page_id: selected.destination.landing_page_id,
      campaign_id: input.campaign_id ?? null,
      affiliate_id: input.affiliate_id ?? null,
      is_fallback: selected.used_fallback,
      redirect_url: rendered.value,
      business_date: businessDate,
      subid: input.subid ?? null,
      subid1: input.subid1 ?? null,
      subid2: input.subid2 ?? null,
      subid3: input.subid3 ?? null,
      source: input.source ?? null,
      user_agent: input.user_agent ?? null,
      created_at: now,
      tracking_domain_id: input.tracking_domain_id ?? null,
      tracking_hostname: input.tracking_hostname ?? null,
    };
    this.clicks.push(click);

    return {
      ...selected,
      click,
      redirect_url: rendered.value,
    };
  }

  analytics(
    rotatorId: string,
    businessDate: string,
  ): RotatorAnalyticsSummary | null {
    const rotator = this.rotators.get(rotatorId);
    if (!rotator) return null;
    const destinations = this.listDestinations(rotatorId);
    const clickStats = destinations.map((d) => ({
      destination_id: d.id,
      is_fallback: d.is_fallback,
      clicks: this.clicks.filter(
        (c) =>
          c.rotator_id === rotatorId &&
          c.destination_id === d.id &&
          c.business_date === businessDate,
      ).length,
    }));
    const conversionStats = destinations.map((d) => ({
      destination_id: d.id,
      accepted: this.caps.getAcceptedCount(rotatorId, d.id, businessDate),
      sold: this.soldByDestination.get(`${rotatorId}:${d.id}:${businessDate}`) ?? 0,
    }));
    return buildRotatorAnalytics({
      rotator_id: rotatorId,
      business_date: businessDate,
      timezone: rotator.timezone,
      destinations: destinations.map((d) => ({
        id: d.id,
        label: d.label,
        is_fallback: d.is_fallback,
        weight: d.weight,
        daily_cap: d.daily_cap,
      })),
      clicks: clickStats,
      conversions: conversionStats,
    });
  }
}

/** Process-wide singleton for admin/redirect when live DB is unavailable. */
const globalStore = globalThis as typeof globalThis & {
  __affluxaRotatorStore?: RotatorMemoryStore;
};

export function getRotatorMemoryStore(): RotatorMemoryStore {
  if (!globalStore.__affluxaRotatorStore) {
    globalStore.__affluxaRotatorStore = new RotatorMemoryStore();
  }
  return globalStore.__affluxaRotatorStore;
}

export type { RotatorWriteInput, RotatorDestinationWriteInput };
