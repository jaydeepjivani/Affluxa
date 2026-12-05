'use client';
import { SearchSelect } from '@affluxa/ui';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { CANONICAL_TRACKING_PARAMS } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/tracking-links/tracking-links.module.css';
import { CopyButton } from '@/components/copy-button';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';
import { LOCKED_PARAMS, OPTIONAL_PARAMS, previewTrackingLink, trackingInputError, type OptionalParam } from '@/lib/tracking/tracking-link-view';

type Ref = { id: string; name: string; status?: string; short_code?: string | null };
export type PairAssignment = { affiliate_id: string; campaign_id: string; status: string };
export type QuickLandingPage = { id: string; campaign_id: string; label: string; destination_url: string };
export type PairLinks = { ok: boolean; count: number; items: Array<{ id: string; click_id: string; url: string; created: string; tags: string[] }> };

const PARAM_NOTES: Record<string, string> = {
  affiliate_id: 'Locked server-side',
  campaign_id: 'Locked server-side',
  click_id: 'Auto-generated if omitted',
  source: 'Optional traffic source',
};

const EMPTY_SUBS: Record<OptionalParam, string> = { sub1: '', sub2: '', sub3: '', sub4: '', sub5: '', source: '' };

function GenerateButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Generating…' : 'Generate link'}
    </button>
  );
}

/**
 * Create a tracking link. Posts the same fields as before (base_url, affiliate_id,
 * campaign_id, sub1–sub5, source) to createTrackingLinkAction; the preview uses the
 * server's own buildTrackingLink. Pickers fall back to UUID inputs when lists are empty.
 */
export function TrackingLinkForm({
  action,
  affiliates = [],
  campaigns = [],
  campaignsTruncated = false,
  assignments = null,
  landingPages = [],
  loadPairLinks,
}: {
  action: (formData: FormData) => Promise<void>;
  affiliates?: Ref[];
  campaigns?: Ref[];
  /** The campaign picker only holds the newest campaigns; allow entering any UUID. */
  campaignsTruncated?: boolean;
  /** Assignments for the pair check; null when they couldn't be loaded. */
  assignments?: PairAssignment[] | null;
  /** Assignable landing pages, offered as base URL quick picks for the campaign. */
  landingPages?: QuickLandingPage[];
  /** Loads the links already generated for a pair (server action); omitted → section hidden. */
  loadPairLinks?: (affiliateId: string, campaignId: string) => Promise<PairLinks>;
}) {
  const [affiliateId, setAffiliateId] = useState('');
  const [affiliateOther, setAffiliateOther] = useState(false);
  const [pairLinks, setPairLinks] = useState<{ key: string; data: PairLinks | null } | null>(null);
  const [campaignId, setCampaignId] = useState('');
  const [campaignOther, setCampaignOther] = useState(false);
  const [baseUrl, setBaseUrl] = useState('');
  const [subs, setSubs] = useState(EMPTY_SUBS);
  const [error, setError] = useState<string | null>(null);
  const [inserted, setInserted] = useState<string | null>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const urlFocused = useRef(false);

  const affiliate = affiliateId.trim();
  const campaign = campaignId.trim();
  const affiliateCode = affiliates.find((item) => item.id === affiliate)?.short_code;
  const campaignCode = campaigns.find((item) => item.id === campaign)?.short_code;
  const preview = previewTrackingLink({
    base_url: baseUrl,
    affiliate_id: affiliate,
    campaign_id: campaign,
    affiliate_code: affiliateCode,
    campaign_code: campaignCode,
    ...subs,
  });
  const pairReady = Boolean(affiliate && campaign);
  const assignment = pairReady && assignments ? assignments.find((a) => a.affiliate_id === affiliate && a.campaign_id === campaign) : undefined;
  const pagesForCampaign = landingPages.filter((page) => page.campaign_id === campaign);
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const pairKey = UUID.test(affiliate) && UUID.test(campaign) ? `${affiliate}:${campaign}` : '';
  const shownPair = pairLinks && pairLinks.key === pairKey ? pairLinks.data : null;

  // Fetch the pair's existing links by pair (not from a capped list); ignore stale replies.
  useEffect(() => {
    if (!pairKey || !loadPairLinks) return;
    let current = true;
    const [a, c] = pairKey.split(':');
    loadPairLinks(a, c)
      .then((data) => current && setPairLinks({ key: pairKey, data }))
      .catch(() => current && setPairLinks({ key: pairKey, data: { ok: false, count: 0, items: [] } }));
    return () => {
      current = false;
    };
  }, [pairKey, loadPairLinks]);

  function insertParam(name: string) {
    const token = `{${name}}`;
    void navigator.clipboard?.writeText(token).catch(() => undefined);
    const input = urlRef.current;
    const start = urlFocused.current ? input?.selectionStart ?? baseUrl.length : baseUrl.length;
    const end = urlFocused.current ? input?.selectionEnd ?? baseUrl.length : baseUrl.length;
    setBaseUrl(baseUrl.slice(0, start) + token + baseUrl.slice(end));
    setError(null);
    setInserted(token);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const problem = trackingInputError({ base_url: baseUrl.trim(), affiliate_id: affiliate, campaign_id: campaign });
    if (problem) {
      event.preventDefault();
      setError(problem);
    }
  }

  function clearAll() {
    setAffiliateId('');
    setAffiliateOther(false);
    setCampaignId('');
    setCampaignOther(false);
    setBaseUrl('');
    setSubs(EMPTY_SUBS);
    setError(null);
    setInserted(null);
  }

  return (
    <div className={ui.split}>
      <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.card} aria-labelledby="tl-new">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="tl-new">
            Generate link
          </h2>
          <span className={ui.cardNote}>* required</span>
        </div>
        <div className={ui.grid2}>
          <label className={ui.field} htmlFor="tl-affiliate">
            Affiliate *
            {affiliates.length ? (
              <SearchSelect
                id="tl-affiliate"
                name={affiliateOther ? undefined : 'affiliate_id'}
                required
                value={affiliateOther ? '__other' : affiliateId}
                onChange={(e) => {
                  const other = e.target.value === '__other';
                  setAffiliateOther(other);
                  setAffiliateId(other ? '' : e.target.value);
                  setError(null);
                }}
                className={ui.input}
              >
                <option value="" disabled>
                  Select affiliate
                </option>
                {affiliates.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.status && item.status !== 'active' ? ` (${item.status})` : ''}
                  </option>
                ))}
                <option value="__other">Other affiliate (enter UUID)…</option>
              </SearchSelect>
            ) : null}
            {!affiliates.length || affiliateOther ? (
              <input
                id={affiliates.length ? 'tl-affiliate-uuid' : 'tl-affiliate'}
                name="affiliate_id"
                required
                aria-label={affiliates.length ? 'Affiliate UUID' : undefined}
                value={affiliateId}
                onChange={(e) => setAffiliateId(e.target.value)}
                placeholder="Affiliate ID (UUID)"
                className={`${ui.input} ${ui.inputMono}`}
              />
            ) : null}
          </label>
          <label className={ui.field} htmlFor="tl-campaign">
            Campaign *
            {campaigns.length ? (
              <SearchSelect
                id="tl-campaign"
                name={campaignOther ? undefined : 'campaign_id'}
                required
                value={campaignOther ? '__other' : campaignId}
                onChange={(e) => {
                  const other = e.target.value === '__other';
                  setCampaignOther(other);
                  setCampaignId(other ? '' : e.target.value);
                  setError(null);
                }}
                className={ui.input}
              >
                <option value="" disabled>
                  Select campaign
                </option>
                {campaigns.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.status && item.status !== 'active' ? ` (${item.status})` : ''}
                  </option>
                ))}
                {campaignsTruncated ? <option value="__other">Other campaign (enter UUID)…</option> : null}
              </SearchSelect>
            ) : null}
            {!campaigns.length || campaignOther ? (
              <input
                id={campaigns.length ? 'tl-campaign-uuid' : 'tl-campaign'}
                name="campaign_id"
                required
                aria-label={campaigns.length ? 'Campaign UUID' : undefined}
                value={campaignId}
                onChange={(e) => setCampaignId(e.target.value)}
                placeholder="Campaign ID (UUID)"
                className={`${ui.input} ${ui.inputMono}`}
              />
            ) : null}
          </label>
        </div>

        {pairReady && assignments ? (
          assignment && assignment.status === 'active' ? (
            <p className={`${styles.pair} ${styles.pairOk}`} role="status">
              <b>Assigned</b>
              <span>This affiliate is actively assigned to the campaign.</span>
            </p>
          ) : (
            <p className={`${styles.pair} ${styles.pairWarn}`} role="status">
              <b>{assignment ? 'Assignment inactive' : 'Not assigned'}</b>
              <span>
                {assignment
                  ? 'The link will generate, but this pair is currently inactive.'
                  : 'The link will generate, but this affiliate isn’t assigned to the campaign yet.'}
              </span>
              <Link href="/assignments/new" className={`${ui.cardLink} ${ui.pushRight}`}>
                Assign →
              </Link>
            </p>
          )
        ) : null}

        <label className={ui.field} htmlFor="tl-url">
          <span className={ui.fieldLabel}>Base URL (https) *</span>
          <input
            id="tl-url"
            ref={urlRef}
            name="base_url"
            required
            spellCheck={false}
            value={baseUrl}
            onFocus={() => {
              urlFocused.current = true;
            }}
            onChange={(e) => {
              setBaseUrl(e.target.value);
              setError(null);
            }}
            placeholder="https://go.example.com/offer?sub={sub1}"
            aria-invalid={!preview.ok && preview.error ? true : undefined}
            aria-describedby="tl-url-hint"
            className={`${ui.input} ${ui.inputMono}`}
          />
          <span id="tl-url-hint" className={!preview.ok && preview.error ? ui.fieldError : ui.fieldHint}>
            {!preview.ok && preview.error ? preview.error : 'Absolute http(s) URL. Tracking params are appended on generate.'}
          </span>
        </label>

        {pagesForCampaign.length ? (
          <div className={styles.fieldset}>
            <span className={styles.legend}>Use landing page</span>
            <span className={styles.chips}>
              {pagesForCampaign.map((page) => (
                <button
                  key={page.id}
                  type="button"
                  className={`${ui.chip} ${ui.chipAcc}`}
                  title={page.destination_url}
                  onClick={() => {
                    setBaseUrl(page.destination_url);
                    setError(null);
                  }}
                >
                  {page.label}
                </button>
              ))}
            </span>
          </div>
        ) : null}

        <div className={styles.fieldset}>
          <span className={styles.legend}>Tracking params (copy / insert) · Affluxa also appends the locked identity params</span>
          <span className={styles.chips}>
            {CANONICAL_TRACKING_PARAMS.map((name) => {
              const locked = (LOCKED_PARAMS as readonly string[]).includes(name);
              return (
                <button
                  key={name}
                  type="button"
                  className={styles.param}
                  data-locked={locked}
                  title={`${PARAM_NOTES[name] ?? 'Optional sub-id'} — click to copy and insert`}
                  onClick={() => insertParam(name)}
                >
                  {locked ? <span aria-hidden="true">🔒 </span> : null}
                  {name}
                </button>
              );
            })}
          </span>
          {inserted ? (
            <span className={ui.fieldHint} role="status" aria-live="polite">
              Copied <span className={ui.mono}>{inserted}</span> and inserted into the base URL.
            </span>
          ) : null}
        </div>

        <div className={styles.subs}>
          {OPTIONAL_PARAMS.map((key) => (
            <label key={key} className={ui.field} htmlFor={`tl-${key}`}>
              {key === 'source' ? 'Source' : `Sub${key.slice(3)}`}
              <input
                id={`tl-${key}`}
                name={key}
                maxLength={200}
                value={subs[key]}
                onChange={(e) => setSubs((current) => ({ ...current, [key]: e.target.value }))}
                placeholder={key === 'source' ? 'meta' : key}
                className={`${ui.input} ${ui.inputMono}`}
              />
            </label>
          ))}
        </div>

        {error ? (
          <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Fix before generating:</b>
            <span>{error}</span>
          </p>
        ) : null}
        <div className={ui.formFoot}>
          <GenerateButton />
          <button type="button" className={ui.btn} onClick={clearAll}>
            Clear
          </button>
          <Link href="/tracking-links" className={ui.btn}>
            Cancel
          </Link>
          <span className={`${ui.note} ${ui.pushRight}`}>
            Audited as <span className={ui.mono}>tracking_link.generate</span>
          </span>
        </div>
      </form>

      <div className={ui.col}>
        <section className={ui.card} aria-labelledby="tl-preview">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="tl-preview">
              Preview
            </h2>
            <span className={ui.cardNote}>{preview.ok ? 'Final link' : preview.empty ? 'Waiting for input' : 'Invalid'}</span>
          </div>
          {preview.ok ? (
            <>
              <p className={styles.preview}>
                {preview.base}
                {preview.parts.map((part, index) => (
                  <span key={`${part.key}-${index}`}>
                    {index === 0 ? '?' : '&'}
                    <span className={part.locked ? styles.pvLocked : undefined}>{part.key}</span>=
                    <span className={part.auto ? styles.pvAuto : undefined}>{part.value}</span>
                  </span>
                ))}
                {preview.hash}
              </p>
              <dl className={styles.detail}>
                {preview.parts.map((part, index) => (
                  <div key={`${part.key}-${index}`} style={{ display: 'contents' }}>
                    <dt>
                      {part.key}
                      {part.locked ? <span className={styles.lock}>LOCKED</span> : null}
                    </dt>
                    <dd className={part.auto ? styles.pvAuto : ui.mono}>{part.value}</dd>
                  </div>
                ))}
              </dl>
              {preview.overwritten.length ? (
                <p className={styles.warn}>
                  <b>Overwritten:</b> the base URL already sets {preview.overwritten.join(', ')}; the server replaces {preview.overwritten.length === 1 ? 'it' : 'them'}.
                </p>
              ) : null}
            </>
          ) : preview.empty ? (
            <p className={ui.note}>Pick an affiliate, a campaign and a base URL to see the final link.</p>
          ) : (
            <p className={ui.fieldError}>{preview.error}</p>
          )}
        </section>

        <p className={ui.note}>
          <b>Locked attribution.</b> affiliate_id, campaign_id and click_id are set by the server. Any values already in the base URL are
          overwritten, so a shared link can&apos;t be re-attributed.
        </p>

        {pairKey && loadPairLinks ? (
          <section className={ui.card} aria-labelledby="tl-pair" aria-busy={!shownPair}>
            <div className={ui.cardHead}>
              <h2 className={ui.cardTitle} id="tl-pair">
                Existing links for this pair
              </h2>
              {shownPair?.ok ? <span className={ui.cardNote}>{shownPair.count}</span> : null}
            </div>
            {!shownPair ? (
              <p className={ui.note}>Loading…</p>
            ) : !shownPair.ok ? (
              <p className={ui.note}>Couldn’t load existing links. Generating still works.</p>
            ) : shownPair.items.length ? (
              <ul className={styles.pairLinks}>
                {shownPair.items.map((link) => (
                  <li key={link.id} className={styles.pairLink}>
                    <span className={styles.cellStack}>
                      <b className={`${ui.mono} ${ui.ellipsis}`}>{link.click_id}</b>
                      <span className={`${ui.sub} ${ui.ellipsis}`}>
                        {link.created}
                        {link.tags.length ? ` · ${link.tags.join(' · ')}` : ''}
                      </span>
                    </span>
                    <CopyButton value={link.url} className={styles.copy} ariaLabel={`Copy link ${link.click_id}`} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className={ui.note}>None yet — this will be the first.</p>
            )}
            <p className={ui.note}>Every generated link gets its own click ID, so reusing one is optional.</p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
