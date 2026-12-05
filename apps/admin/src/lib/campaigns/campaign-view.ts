import {
  CAMPAIGN_STATUSES,
  canTransitionCampaignStatus,
  defaultHostBrand,
  type CampaignRecord,
  type CampaignStatus,
} from '@affluxa/shared';

/** View helpers for the campaign pages (pure; no I/O). */

export function campaignHostLabel(hostname: string | null | undefined): string {
  if (!hostname) return 'No host';
  return defaultHostBrand(hostname)?.label ?? hostname;
}

export const PAYOUT_MODEL_HINT: Record<string, string> = {
  CPL: 'per accepted lead',
  CPA: 'per sold lead (acquisition)',
  RevShare: 'share of revenue',
  fixed: 'fixed fee per period',
};

/**
 * `YYYY-MM-DDTHH:mm` in the *server's* local time — the same zone the action's
 * Date.parse reads it back in. Must run on the server (never in the browser),
 * otherwise saving would shift the time by the browser's UTC offset.
 */
export function toServerLocalInput(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Statuses reachable from `from`, excluding staying put. */
export function nextStatuses(from: CampaignStatus): CampaignStatus[] {
  return CAMPAIGN_STATUSES.filter((to) => to !== from && canTransitionCampaignStatus(from, to));
}

export function payoutLabel(campaign: Pick<CampaignRecord, 'payout_amount' | 'payout_currency' | 'payout_model'>): string {
  if (campaign.payout_amount == null) return `— · ${campaign.payout_model}`;
  return `${campaign.payout_amount.toFixed(2)} ${campaign.payout_currency} · ${campaign.payout_model}`;
}

export function capsLabel(campaign: Pick<CampaignRecord, 'daily_cap' | 'total_cap'>): string {
  const fmt = (value: number | null) => (value == null ? 'unlimited' : value.toLocaleString('en-GB'));
  return `${fmt(campaign.daily_cap)} / day · ${fmt(campaign.total_cap)} total`;
}

export type RunWindow = { state: string; tone: 'ok' | 'warn' | 'mute' | 'acc' };

const DAY = 24 * 60 * 60 * 1000;

/** Whether the campaign is serving traffic right now, from status + start/end. */
export function runWindow(
  campaign: Pick<CampaignRecord, 'status' | 'starts_at' | 'ends_at'>,
  now: Date,
): RunWindow {
  const starts = campaign.starts_at ? new Date(campaign.starts_at) : null;
  const ends = campaign.ends_at ? new Date(campaign.ends_at) : null;
  if (campaign.status === 'archived') return { state: 'Archived', tone: 'mute' };
  if (ends && ends < now) return { state: 'Ended', tone: 'mute' };
  if (starts && starts > now) {
    return { state: `Starts in ${Math.max(1, Math.ceil((starts.getTime() - now.getTime()) / DAY))} days`, tone: 'acc' };
  }
  if (campaign.status === 'paused') return { state: 'Paused', tone: 'warn' };
  if (campaign.status === 'draft') return { state: 'Not live (draft)', tone: 'mute' };
  if (ends) return { state: `Live · ${Math.max(1, Math.ceil((ends.getTime() - now.getTime()) / DAY))} days left`, tone: 'ok' };
  return { state: 'Live', tone: 'ok' };
}

/** Same split/upper-case/dedupe as the server's parseRegions; invalid codes reported separately. */
export function parseRegionsPreview(raw: string): { codes: string[]; invalid: string[] } {
  const codes: string[] = [];
  const invalid: string[] = [];
  for (const part of raw.split(/[\s,]+/).map((item) => item.trim()).filter(Boolean)) {
    const code = part.toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) invalid.push(part);
    else if (!codes.includes(code)) codes.push(code);
  }
  return { codes, invalid };
}

export function toneClassName(status: string): string {
  switch (status) {
    case 'active':
      return 'tone-active';
    case 'paused':
    case 'suspended':
      return 'tone-paused';
    case 'draft':
      return 'tone-draft';
    default:
      return 'tone-archived';
  }
}
