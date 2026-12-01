import Link from 'next/link';
import { roleHasPermission, type AffiliateOwnLinks } from '@affluxa/shared';
import { requirePortalPage } from '@/lib/affiliate-portal/portal-page';
import { listAffiliateOwnLinks, listAffiliateTrackingLinks } from '@/lib/affiliate-portal/portal-service';
import {
  MACRO_GUIDE,
  activeCampaignsDetail,
  builderBase,
  filterOwnLinks,
  linksCopy,
  urlParts,
  variantsByCampaign,
  type GenerateLinkState,
} from '@/lib/affiliate-portal/links-view';
import { formatAffiliateDateTime } from '@/lib/affiliates/affiliate-view';
import { firstName, greetingFor } from '@/lib/format';
import { PortalShell } from '@/components/portal-shell';
import { CopyButton } from '@/components/copy-button';
import { ShareLinkButton } from '@/components/portal-links-share';
import { PortalLinkBuilder } from '@/components/portal-links-builder';
import { generatePortalLinkAction } from './actions';
import ui from '../../clear-ui.module.css';
import styles from './links.module.css';

type SearchParams = Promise<{ q?: string }>;
type LinksResult = { ok: true; value: AffiliateOwnLinks } | { ok: false; error: string; status?: number };

export type VariantView = { id: string; url: string; click_id: string; tags: string[]; created: string };
/** Generated links per campaign; { ok: false } when the history could not be loaded. */
export type VariantsByCampaign = { ok: true; value: Record<string, { total: number; items: VariantView[] }> } | { ok: false };

const PATH = '/portal/links';

export default async function PortalLinksPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requirePortalPage('affiliate.links.read', PATH);
  const { q = '' } = await searchParams;
  const { profile } = ctx;

  // Same permission as GET /api/affiliate/links (with and without ?history=1).
  const [result, history] = await Promise.all([
    listAffiliateOwnLinks(profile.affiliate_id),
    listAffiliateTrackingLinks(profile.affiliate_id).catch(() => null),
  ]);

  let variants: VariantsByCampaign = { ok: false };
  if (history && history.ok) {
    const grouped = variantsByCampaign(history.value);
    variants = {
      ok: true,
      value: Object.fromEntries(
        Object.entries(grouped).map(([campaignId, group]) => [
          campaignId,
          {
            total: group.total,
            items: group.items.map(({ id, url, click_id, tags, created_at }) => ({
              id,
              url,
              click_id,
              tags,
              created: created_at ? formatAffiliateDateTime(created_at, ctx.timezone) : '',
            })),
          },
        ]),
      ),
    };
  }

  return (
    <PortalLinksScreen
      user={ctx.user}
      company={{
        name: ctx.company.name,
        detail: result.ok ? activeCampaignsDetail(new Set(result.value.campaigns.map((c) => c.campaign_id)).size, ctx.currency) : ctx.currency,
      }}
      brand={ctx.brand}
      greeting={`${greetingFor(ctx.timezone)}, ${firstName(ctx.user.name)}`}
      q={q}
      result={result}
      variants={variants}
      generate={roleHasPermission(profile.role, 'affiliate.links.generate') ? generatePortalLinkAction : undefined}
    />
  );
}

export function PortalLinksScreen({
  user,
  company,
  brand,
  greeting,
  q = '',
  result,
  variants = { ok: false },
  generate,
}: {
  user: { name: string; email?: string | null };
  company: { name: string; detail?: string };
  brand?: string;
  greeting?: string;
  q?: string;
  result: LinksResult;
  variants?: VariantsByCampaign;
  /** Server action; omitted when the role can't generate links (builder hidden). */
  generate?: (state: GenerateLinkState, formData: FormData) => Promise<GenerateLinkState>;
}) {
  const query = q.trim();
  const all = result.ok ? result.value : null;
  const shown = all ? filterOwnLinks(all, query) : null;
  const hasAny = Boolean(all && (all.campaigns.length || all.rotators.length));

  return (
    <PortalShell activeHref={PATH} user={user} company={company} brand={brand} greeting={greeting}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>{linksCopy.title}</h1>
            <p className={ui.lede}>{linksCopy.description}</p>
          </div>
          {hasAny ? (
            <form method="get" action={PATH} role="search" className={`${ui.headerActions} ${styles.search}`}>
              <label className={styles.searchField}>
                <span className="afx-visually-hidden">Search links</span>
                <input type="search" name="q" defaultValue={query} placeholder="Search campaign or rotator" className={ui.input} />
              </label>
              <button type="submit" className={ui.btn}>
                Search
              </button>
              {query ? (
                <Link href={PATH} className={ui.cardLink}>
                  Clear
                </Link>
              ) : null}
            </form>
          ) : null}
        </header>

        {!result.ok ? (
          <div className={ui.errorBox} role="alert">
            <b>We couldn&apos;t load your links</b>
            <p>Links you already shared keep working. Try again in a moment.</p>
            <p className={ui.sub}>{result.error}</p>
            <p>
              <a href={PATH} className={`${ui.btn} ${ui.btnSm}`}>
                Retry
              </a>
            </p>
          </div>
        ) : !hasAny ? (
          <section className={ui.card}>
            <div className={ui.empty}>
              <b>No campaigns assigned yet</b>
              <p>Links appear here as soon as you are assigned to an active campaign. Ask your account manager which offers fit your traffic.</p>
            </div>
          </section>
        ) : (
          <>
            {query && shown && !shown.campaigns.length && !shown.rotators.length ? (
              <p className={`${ui.banner} ${ui.bannerBad}`} role="status">
                <b>No links match “{query}”</b>
                <Link href={PATH} className={ui.cardLink}>
                  Show all links
                </Link>
              </p>
            ) : null}

            {shown && shown.campaigns.length ? (
              <section aria-labelledby="pl-campaigns" className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2 className={ui.cardTitle} id="pl-campaigns">
                    Campaign links
                  </h2>
                  <span className={ui.sub}>Direct to the offer · one per campaign</span>
                </div>
                <div className={styles.campGrid}>
                  {shown.campaigns.map((link) => {
                    const parts = urlParts(link.tracking_url);
                    const group = variants.ok ? variants.value[link.campaign_id] : undefined;
                    return (
                      <article key={link.campaign_id} className={`${ui.card} ${styles.camp}`} aria-label={link.campaign_name}>
                        <div className={styles.campTop}>
                          <b className={ui.ellipsis}>{link.campaign_name}</b>
                          <span className={`${ui.pill} ${link.campaign_status === 'active' ? ui['tone-active'] : ui['tone-paused']}`}>
                            {link.campaign_status}
                          </span>
                        </div>
                        <span className={ui.sub}>
                          {link.tracking_url ? `Active assignment${link.click_id ? ` · click_id ${link.click_id}` : ''}` : 'Active assignment'}
                        </span>
                        {link.tracking_url ? (
                          <p className={styles.url}>
                            {parts ? (
                              <>
                                {parts.base}
                                {parts.parts.map((part, index) => (
                                  <span key={`${part.key}-${index}`}>
                                    {index === 0 ? '?' : '&'}
                                    <span className={part.locked ? styles.pvLocked : undefined}>{part.key}</span>={part.value}
                                  </span>
                                ))}
                              </>
                            ) : (
                              link.tracking_url
                            )}
                          </p>
                        ) : (
                          <p className={ui.note}>No rotator is attached to this campaign yet, so there is no link to send traffic to.</p>
                        )}
                        {link.tracking_url ? (
                          <div className={styles.actions}>
                            <CopyButton
                              value={link.tracking_url}
                              withOrigin={link.tracking_url.startsWith('/')}
                              label={linksCopy.copyAction}
                              className={`${ui.btnPrimary} ${ui.btnSm}`}
                              ariaLabel={`${linksCopy.copyAction}: ${link.campaign_name}`}
                            />
                            <ShareLinkButton url={link.tracking_url} title={link.campaign_name} label={linksCopy.shareAction} className={`${ui.btn} ${ui.btnSm}`} />
                          </div>
                        ) : null}
                        {generate && link.tracking_url ? (
                          <PortalLinkBuilder
                            campaignId={link.campaign_id}
                            campaignName={link.campaign_name}
                            base={builderBase(link.tracking_url)}
                            action={generate}
                          />
                        ) : null}
                        {group && group.items.length ? (
                          <div className={styles.variants}>
                            <span className={ui.eyebrow}>
                              Your variants{group.total > group.items.length ? ` · latest ${group.items.length} of ${group.total}` : ''}
                            </span>
                            <ul>
                              {group.items.map((variant) => (
                                <li key={variant.id} className={styles.variant}>
                                  <span className={styles.cellStack}>
                                    <span className={ui.chips}>
                                      {variant.tags.length ? (
                                        variant.tags.map((tag) => (
                                          <span key={tag} className={ui.chip}>
                                            {tag}
                                          </span>
                                        ))
                                      ) : (
                                        <span className={ui.sub}>No sub IDs</span>
                                      )}
                                    </span>
                                    <span className={`${ui.sub} ${ui.ellipsis}`}>
                                      {variant.created ? `${variant.created} · ` : ''}
                                      <span className={ui.mono}>{variant.click_id}</span>
                                    </span>
                                  </span>
                                  <CopyButton value={variant.url} className={`${ui.btn} ${ui.btnSm}`} ariaLabel={`Copy variant ${variant.click_id}`} />
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {shown && shown.rotators.length ? (
              <section className={ui.card} aria-labelledby="pl-rotators">
                <div className={ui.cardHead}>
                  <h2 className={ui.cardTitle} id="pl-rotators">
                    Rotator links
                  </h2>
                  <span className={ui.cardNote}>One link · the platform picks the best page</span>
                </div>
                <ul className={styles.rotList}>
                  {shown.rotators.map((link) => (
                    <li key={`${link.rotator_id}:${link.campaign_id}`} className={styles.rot}>
                      <span className={styles.cellStack}>
                        <b className={ui.ellipsis}>{link.rotator_name}</b>
                        <span className={ui.sub}>{link.campaign_name}</span>
                        <span className={`${ui.mono} ${styles.urlText}`}>{link.public_url}</span>
                      </span>
                      <span className={styles.actions}>
                        <CopyButton
                          value={link.public_url}
                          withOrigin={link.public_url.startsWith('/')}
                          label={linksCopy.copyAction}
                          className={`${ui.btn} ${ui.btnSm}`}
                          ariaLabel={`${linksCopy.copyAction}: ${link.rotator_name}`}
                        />
                        <ShareLinkButton url={link.public_url} title={link.rotator_name} label={linksCopy.shareAction} className={`${ui.btn} ${ui.btnSm}`} />
                      </span>
                    </li>
                  ))}
                </ul>
                <p className={ui.note}>Weights, caps and destinations are managed by the platform and can change without changing your link.</p>
              </section>
            ) : null}

            <div className={ui.split}>
              <section className={ui.card} aria-labelledby="pl-which">
                <div className={ui.cardHead}>
                  <h2 className={ui.cardTitle} id="pl-which">
                    Which link should I use?
                  </h2>
                </div>
                <div className={ui.grid2}>
                  <p className={styles.tip}>
                    <b>Campaign link</b>
                    <span>Goes straight to one landing page. Best when your creative matches that page.</span>
                  </p>
                  <p className={styles.tip}>
                    <b>Rotator link</b>
                    <span>Short and stable. Clicks are spread over the best-performing pages and caps are handled for you.</span>
                  </p>
                </div>
              </section>

              <section className={ui.card} aria-labelledby="pl-params">
                <div className={ui.cardHead}>
                  <h2 className={ui.cardTitle} id="pl-params">
                    Tracking parameters
                  </h2>
                </div>
                <ul className={styles.guide}>
                  {MACRO_GUIDE.map((item) => (
                    <li key={item.term || item.text}>
                      {item.term ? <code className={ui.mono}>{item.term}</code> : null}
                      <span>{item.text}</span>
                    </li>
                  ))}
                </ul>
                <Link href="/portal/postbacks" className={ui.cardLink}>
                  Track conversions in your own tool — set up a postback with {'{click_id}'} →
                </Link>
              </section>
            </div>
          </>
        )}
      </div>
    </PortalShell>
  );
}
