/**
 * Follow a partner's own tracking URL until it redirects onto an Affluxa
 * /r/{slug} link, then describe the values their platform appended.
 * The Affluxa URL is not requested, so this does not record an Affluxa click.
 */
import {
  TRACKING_PROBE_SLUG,
  validateDestinationUrl,
  type PostbackMacroContext,
} from '@affluxa/shared';

function hostName(value: string): string {
  return value.trim().toLowerCase().replace(/\.$/, '');
}

export const MAX_PARTNER_HOPS = 6;

export type PartnerHop = {
  url: string;
  /** HTTP status that produced the next hop. Null when this URL was not requested. */
  status: number | null;
  note: string;
};

export type InboundTracking = {
  href: string;
  slug: string;
  affiliate_ref: string | null;
  campaign_ref: string | null;
  /** Query subid, otherwise sub1. Same read as a live /r/{slug} click. */
  subid: string | null;
  /** Query subid1, otherwise sub2. */
  subid1: string | null;
  /** Query subid2, otherwise sub3. */
  subid2: string | null;
  /** Query subid3, otherwise sub4. */
  subid3: string | null;
  source: string | null;
  params: Array<{ key: string; value: string }>;
};

export type FollowResult =
  | { ok: true; hops: PartnerHop[]; inbound: InboundTracking; direct: boolean }
  | { ok: false; error: string };

function text(value: string | null): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}

/** Affluxa tracking URL on one of our hosts: /r/{slug}, not the probe path. */
export function affluxaTrackingTarget(
  value: URL,
  hosts: readonly string[],
): { slug: string } | null {
  const host = hostName(value.hostname);
  if (!host || !hosts.some((item) => hostName(item) === host)) return null;
  const parts = value.pathname.split('/').filter(Boolean);
  if (parts.length !== 2 || parts[0] !== 'r') return null;
  let slug = '';
  try {
    slug = decodeURIComponent(parts[1] ?? '');
  } catch {
    return null;
  }
  if (!slug || slug === TRACKING_PROBE_SLUG || slug.length > 120) return null;
  return { slug };
}

export function captureInbound(value: URL, slug: string): InboundTracking {
  const query = value.searchParams;
  return {
    href: value.toString(),
    slug,
    affiliate_ref: text(query.get('affiliate_id')),
    campaign_ref: text(query.get('campaign_id')),
    subid: text(query.get('subid')) ?? text(query.get('sub1')),
    subid1: text(query.get('subid1')) ?? text(query.get('sub2')),
    subid2: text(query.get('subid2')) ?? text(query.get('sub3')),
    subid3: text(query.get('subid3')) ?? text(query.get('sub4')),
    source: text(query.get('source')),
    params: [...query.entries()].map(([key, entry]) => ({ key, value: entry })),
  };
}

/**
 * Values a lead postback would send for this click. Matches fire-lead-postbacks:
 * {sub1} prefers the stored subid1 (query sub2) and falls back to subid (query sub1).
 * {click_id} is Affluxa's id, not the partner's.
 */
export function postbackContextFromInbound(
  inbound: InboundTracking,
  input: {
    affluxaClickId: string;
    affiliateId: string | null;
    campaignId: string | null;
    eventId: string;
    externalLeadId: string;
    status: string | null;
    payout: number | null;
    currency: string | null;
    timestamp?: string | null;
  },
): PostbackMacroContext {
  return {
    click_id: input.affluxaClickId,
    affiliate_id: input.affiliateId,
    campaign_id: input.campaignId,
    external_lead_id: input.externalLeadId,
    status: input.status,
    payout: input.payout,
    currency: input.currency,
    sub1: inbound.subid1 || inbound.subid,
    sub2: inbound.subid2,
    sub3: inbound.subid3,
    event_id: input.eventId,
    timestamp: input.timestamp ?? String(Math.floor(Date.now() / 1000)),
  };
}

export type MacroFill = { macro: string; value: string; source: string };

export function macroFills(inbound: InboundTracking, context: PostbackMacroContext): MacroFill[] {
  const sub1Source = inbound.subid1
    ? 'query sub2 (stored as subid1, and {sub1} prefers it)'
    : inbound.subid
      ? 'query sub1 (stored as subid)'
      : 'empty';
  return [
    { macro: '{click_id}', value: context.click_id ?? '', source: 'Minted by Affluxa for this preview. Their platform does not know it.' },
    { macro: '{affiliate_id}', value: context.affiliate_id ?? '', source: 'Affiliate on the tracking link' },
    { macro: '{campaign_id}', value: context.campaign_id ?? '', source: 'Campaign on the tracking link' },
    { macro: '{sub1}', value: context.sub1 ?? '', source: sub1Source },
    { macro: '{sub2}', value: context.sub2 ?? '', source: inbound.subid2 ? 'query sub3 (stored as subid2)' : 'empty' },
    { macro: '{sub3}', value: context.sub3 ?? '', source: inbound.subid3 ? 'query sub4 (stored as subid3)' : 'empty' },
    { macro: '{sub4}', value: '', source: 'Not stored on a click' },
    { macro: '{sub5}', value: '', source: 'Not stored on a click' },
  ];
}

export function templateWarnings(template: string, inbound: InboundTracking): string[] {
  const warnings: string[] = [];
  if (template.includes('{click_id}')) {
    warnings.push('This template sends {click_id}, which is Affluxa’s id. Their platform will reject it unless their click id arrived in a different macro and that macro is the one in the URL.');
  }
  if (template.includes('{sub1}') && inbound.subid && inbound.subid1 && inbound.subid !== inbound.subid1) {
    warnings.push(`{sub1} sends “${inbound.subid1}” from query sub2, not “${inbound.subid}” from query sub1. Put their click id in the parameter this template reads.`);
  }
  if (template.includes('{sub4}') || template.includes('{sub5}')) {
    warnings.push('{sub4} and {sub5} are empty on a click. A live postback does not fill them.');
  }
  return warnings;
}

export function destinationParamRows(urlString: string): Array<{ key: string; value: string }> {
  let url: URL;
  try {
    url = new URL(urlString);
  } catch {
    return [];
  }
  const rows = [...url.searchParams.entries()].map(([key, value]) => ({ key, value }));
  const hash = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
  const splitAt = hash.indexOf('?');
  if (splitAt !== -1) {
    for (const [key, value] of new URLSearchParams(hash.slice(splitAt + 1))) {
      rows.push({ key, value });
    }
  }
  return rows;
}

async function missingRedirect(response: Response, url: string): Promise<string> {
  let snippet = '';
  try {
    snippet = (await response.text()).replace(/\s+/g, ' ').slice(0, 180);
  } catch {
    snippet = '';
  }
  const flagged = /fraud|disabled|blocked/i.test(snippet);
  const where = `Last response was HTTP ${response.status} from ${url}.`;
  if (flagged) {
    return `Their tracker flagged the server request and did not send the Affluxa URL. Run the test in your browser so their click is recorded there. ${where}`;
  }
  return `Their link did not redirect to an Affluxa tracking URL. Paste the link from their dashboard, the one their platform uses to send the click. ${where}`;
}

function safeUrl(value: string): { ok: true; value: URL } | { ok: false; error: string } {
  const validated = validateDestinationUrl(value, { allowHttp: true });
  if (!validated.ok) return { ok: false, error: validated.error.replace(/^destination_url/, 'partner link') };
  return { ok: true, value: new URL(validated.value) };
}

export async function followPartnerLink(
  start: string,
  hosts: readonly string[],
  fetchImpl: typeof fetch = fetch,
): Promise<FollowResult> {
  const first = safeUrl(start);
  if (!first.ok) return first;
  if (!hosts.length) return { ok: false, error: 'No Affluxa tracking host is configured.' };

  const own = affluxaTrackingTarget(first.value, hosts);
  if (own) {
    return {
      ok: true,
      direct: true,
      hops: [
        {
          url: first.value.toString(),
          status: null,
          note: 'This URL is already an Affluxa tracking link. Their platform did not record a click.',
        },
      ],
      inbound: captureInbound(first.value, own.slug),
    };
  }

  const seen = new Set<string>();
  let current = first.value;
  const hops: PartnerHop[] = [];

  for (let hop = 0; hop < MAX_PARTNER_HOPS; hop += 1) {
    const key = current.toString();
    if (seen.has(key)) return { ok: false, error: 'Their tracking link redirected in a loop.' };
    seen.add(key);

    let response: Response;
    try {
      response = await fetchImpl(key, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          accept: 'text/html,application/xhtml+xml',
          'user-agent': 'Mozilla/5.0 (compatible; AffluxaLinkTest/1.0)',
        },
        signal: AbortSignal.timeout(8000),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'request failed';
      return { ok: false, error: `Could not open their tracking link. ${message}` };
    }

    const location = response.headers.get('location');
    const redirected = response.status >= 300 && response.status < 400;
    if (!redirected || !location) {
      hops.push({ url: key, status: response.status, note: 'Answered without a redirect.' });
      return { ok: false, error: await missingRedirect(response, key) };
    }

    let next: URL;
    try {
      next = new URL(location, current);
    } catch {
      return { ok: false, error: 'Their redirect target is not a valid URL.' };
    }
    const safeNext = safeUrl(next.toString());
    if (!safeNext.ok) return { ok: false, error: `Their redirect was blocked. ${safeNext.error}` };

    hops.push({ url: key, status: response.status, note: hop === 0 ? 'Partner tracking link' : 'Intermediate redirect' });
    const landed = affluxaTrackingTarget(safeNext.value, hosts);
    if (landed) {
      hops.push({
        url: safeNext.value.toString(),
        status: null,
        note: 'Landed on Affluxa. This URL was not opened, so no Affluxa click was counted.',
      });
      return { ok: true, direct: false, hops, inbound: captureInbound(safeNext.value, landed.slug) };
    }
    current = safeNext.value;
  }

  return { ok: false, error: 'Their link redirected more than 6 times without reaching Affluxa.' };
}
