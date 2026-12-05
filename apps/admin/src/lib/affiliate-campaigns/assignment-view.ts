import type { AffiliateCampaignRecord, CampaignRecord } from '@affluxa/shared';

/**
 * View helpers for /assignments: name lookups, effective payout and a client-side
 * mirror of the permissions-JSON rules in validateAffiliateCampaignWrite.
 */

export type AffiliateRef = { id: string; name: string; status: string; short_code?: string | null };
export type CampaignRef = Pick<CampaignRecord, 'id' | 'name' | 'status' | 'payout_amount' | 'payout_currency' | 'payout_model' | 'short_code'>;

export type AssignmentRow = AffiliateCampaignRecord & {
  affiliate: AffiliateRef | null;
  campaign: CampaignRef | null;
  overrideLabel: string;
  effectiveLabel: string;
  defaultLabel: string;
  hasOverride: boolean;
  updatedLabel: string;
};

function amountLabel(amount: number | null, currency: string | null, model: string | null): string {
  const value = amount == null ? '—' : `${amount.toFixed(2)}${currency ? ` ${currency}` : ''}`;
  return model ? `${value} · ${model}` : value;
}

export function campaignDefaultLabel(campaign: CampaignRef | null): string {
  if (!campaign) return '—';
  return amountLabel(campaign.payout_amount, campaign.payout_currency, campaign.payout_model);
}

/** Override fields win field by field; anything unset falls back to the campaign default. */
export function effectivePayout(
  override: { payout_amount: number | null; payout_currency: string | null; payout_model: string | null },
  campaign: CampaignRef | null,
): { label: string; hasOverride: boolean } {
  const hasOverride = override.payout_amount != null || Boolean(override.payout_currency) || Boolean(override.payout_model);
  const amount = override.payout_amount ?? campaign?.payout_amount ?? null;
  const currency = override.payout_currency || campaign?.payout_currency || null;
  const model = override.payout_model || campaign?.payout_model || null;
  return { label: amount == null && !model ? '—' : amountLabel(amount, currency, model), hasOverride };
}

/** The list page's previous override column text: amount + currency, or —. */
export function overrideLabel(row: Pick<AffiliateCampaignRecord, 'payout_amount' | 'payout_currency'>): string {
  return row.payout_amount == null ? '—' : `${row.payout_amount} ${row.payout_currency ?? ''}`.trim();
}

export function buildAssignmentRows(
  assignments: AffiliateCampaignRecord[],
  affiliates: AffiliateRef[],
  campaigns: CampaignRef[],
  formatDate: (iso: string) => string,
): AssignmentRow[] {
  const affiliateById = new Map(affiliates.map((affiliate) => [affiliate.id, affiliate]));
  const campaignById = new Map(campaigns.map((campaign) => [campaign.id, campaign]));
  return assignments.map((row) => {
    const campaign = campaignById.get(row.campaign_id) ?? null;
    const effective = effectivePayout(row, campaign);
    return {
      ...row,
      affiliate: affiliateById.get(row.affiliate_id) ?? null,
      campaign,
      overrideLabel: overrideLabel(row),
      effectiveLabel: effective.label,
      defaultLabel: campaignDefaultLabel(campaign),
      hasOverride: effective.hasOverride,
      updatedLabel: formatDate(row.updated_at),
    };
  });
}

/** Mirrors validateAffiliateCampaignWrite's permissions checks so the form can flag problems live. */
export function checkPermissionsJson(raw: string): { ok: true; message: string } | { ok: false; message: string } {
  // The action only defaults a truly empty field to '{}'; whitespace would fail JSON.parse.
  if (raw === '') return { ok: true, message: 'Empty — no extra flags' };
  const text = raw.trim();
  if (!text) return { ok: false, message: 'permissions must be valid JSON.' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, message: 'permissions must be valid JSON.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, message: 'permissions must be a JSON object.' };
  }
  const keys = Object.keys(parsed);
  if (keys.some((key) => /role|admin|service|lead/i.test(key))) {
    return { ok: false, message: 'permissions contains reserved/internal keys.' };
  }
  return { ok: true, message: keys.length ? `Valid · ${keys.length} ${keys.length === 1 ? 'key' : 'keys'}` : 'Valid · no extra flags' };
}

export const RESERVED_PERMISSION_PATTERN = 'role, admin, service, lead';
