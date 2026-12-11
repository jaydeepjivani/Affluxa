'use server';

import { requirePermission } from '@/lib/auth/authorize';
import { appHostsFromEnv } from '@affluxa/shared';
import { listTrackingDomains } from '@/lib/tracking-domains/domain-service';
import { fireCapturedPostback, type CapturedFireResult } from '@/lib/link-test/fire-partner-postback';
import { previewPartnerLink, type PartnerLinkPreview } from '@/lib/link-test/preview-partner-link';

export type RunTestState = {
  url: string;
  error: string | null;
  preview: PartnerLinkPreview | null;
};

export type FireTestState = CapturedFireResult | { ok: false; error: null };

async function trackingHosts(): Promise<string[]> {
  const hosts = new Set(appHostsFromEnv(process.env));
  const domains = await listTrackingDomains().catch(() => null);
  if (domains && domains.ok) {
    for (const domain of domains.value) {
      if (!domain.deleted_at && domain.status !== 'disabled') hosts.add(domain.hostname);
    }
  }
  return [...hosts];
}

function denied(error: unknown): string | null {
  const message = error instanceof Error ? error.message : 'UNAUTHENTICATED';
  if (message === 'UNAUTHENTICATED' || message === 'PROFILE_REQUIRED') return 'Sign in to test a partner link.';
  if (message === 'FORBIDDEN') return 'You do not have access to tracking links.';
  return null;
}

export async function runPartnerLinkTest(_prev: RunTestState, formData: FormData): Promise<RunTestState> {
  const pasted = String(formData.get('partner_url') ?? '').trim();
  const captured = String(formData.get('captured_url') ?? '').trim();
  const url = captured || pasted;
  try {
    await requirePermission('leads.manage');
  } catch (error) {
    return { url: pasted || url, error: denied(error) ?? 'Sign in to test a partner link.', preview: null };
  }
  if (!url) return { url: pasted, error: 'Paste the tracking link from the partner’s dashboard.', preview: null };
  const hosts = await trackingHosts();
  const preview = await previewPartnerLink(url, { hosts, fromPartnerBrowser: captured.length > 0 });
  if (!preview.ok) return { url: pasted || url, error: preview.error, preview: null };
  return { url: pasted || url, error: null, preview: preview.value };
}

function optional(formData: FormData, key: string): string | null {
  const value = String(formData.get(key) ?? '').trim();
  return value.length > 0 ? value : null;
}

export async function firePartnerLinkPostback(_prev: FireTestState, formData: FormData): Promise<FireTestState> {
  try {
    await requirePermission('leads.manage');
  } catch (error) {
    return { ok: false, error: denied(error) ?? 'Sign in to fire a postback.' };
  }
  const payoutRaw = optional(formData, 'payout');
  const payout = payoutRaw == null ? null : Number(payoutRaw);
  return fireCapturedPostback({
    postback_config_id: String(formData.get('postback_config_id') ?? ''),
    affiliate_id: String(formData.get('affiliate_id') ?? ''),
    campaign_id: optional(formData, 'campaign_id'),
    affluxa_click_id: String(formData.get('affluxa_click_id') ?? ''),
    subid: optional(formData, 'subid'),
    subid1: optional(formData, 'subid1'),
    subid2: optional(formData, 'subid2'),
    subid3: optional(formData, 'subid3'),
    event_type: String(formData.get('event_type') ?? ''),
    status: optional(formData, 'status'),
    payout: payout != null && Number.isFinite(payout) ? payout : null,
    currency: optional(formData, 'currency'),
  });
}
