'use client';

import { partnerRotatorPath, publicTrackingRef } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import local from '@/app/assignments/assignments.module.css';
import type { ActiveRotatorOffer } from '@/lib/rotators/rotator-service';
import { CopyButton } from './copy-button';

const PARAMS: Array<{ key: string; value: (affiliateRef: string, campaignRef: string) => string; filled: boolean; note: string }> = [
  { key: 'affiliate_id', value: (affiliateRef) => affiliateRef, filled: true, note: 'This partner, 9-digit code' },
  { key: 'campaign_id', value: (_affiliateRef, campaignRef) => campaignRef, filled: true, note: 'This campaign, 9-digit code' },
  { key: 'subid1', value: () => '{sub1}', filled: false, note: 'Partner replaces {sub1}' },
  { key: 'subid2', value: () => '{sub2}', filled: false, note: 'Partner replaces {sub2}' },
  { key: 'subid3', value: () => '{sub3}', filled: false, note: 'Partner replaces {sub3}' },
];

/** Rotator URLs for one assignment, with real ids and the sub-id placeholders the partner fills. */
export function AssignmentPartnerLinks({
  affiliateId,
  campaignId,
  affiliateCode = null,
  campaignCode = null,
  offers,
  origin,
  trackingHost = '',
}: {
  affiliateId: string;
  campaignId: string;
  affiliateCode?: string | null;
  campaignCode?: string | null;
  offers: ActiveRotatorOffer[];
  /** Public origin without a trailing slash. Used when the campaign has no tracking domain. */
  origin: string;
  /** Assigned tracking hostname. Empty falls back to origin. */
  trackingHost?: string;
}) {
  const affiliateRef = publicTrackingRef(affiliateId, affiliateCode);
  const campaignRef = publicTrackingRef(campaignId, campaignCode);
  const mine = offers.filter((offer) => offer.campaign_id === campaignId && offer.slug);

  return (
    <section className={local.partnerLinks} aria-labelledby="asg-partner-link">
      <span className={ui.eyebrow} id="asg-partner-link">
        Partner link
      </span>
      {mine.length === 0 ? (
        <p className={ui.note}>
          No active rotator is attached to this campaign. Open the rotator, turn this campaign on, set the rotator to active, then reopen this assignment.
        </p>
      ) : (
        mine.map((offer) => {
          const path = partnerRotatorPath(offer.slug, affiliateId, campaignId, affiliateCode, campaignCode);
          const href = trackingHost ? `https://${trackingHost}${path}` : origin ? `${origin}${path}` : path;
          return (
            <div key={offer.id} className={local.partnerLink}>
              <b className={ui.ellipsis}>{offer.name}</b>
              <span className={ui.sub}>/r/{offer.slug}</span>
              <p className={`${ui.mono} ${local.partnerUrl}`}>{href}</p>
              <dl className={local.partnerParams}>
                {PARAMS.map((param) => (
                  <span key={param.key} style={{ display: 'contents' }}>
                    <dt>{param.key}</dt>
                    <dd className={ui.mono}>
                      {param.value(affiliateRef, campaignRef)}
                      <span className={ui.sub}> · {param.note}</span>
                    </dd>
                  </span>
                ))}
              </dl>
              <CopyButton
                value={href}
                withOrigin={href.startsWith('/')}
                icon
                label="Copy link"
                ariaLabel={`Copy partner link for ${offer.name}`}
                className={`${ui.btn} ${ui.btnSm} ${local.partnerCopy}`}
              />
              <p className={ui.note}>click_id is created on each visit and sent to the landing page. It is not part of this link.</p>
            </div>
          );
        })
      )}
    </section>
  );
}
