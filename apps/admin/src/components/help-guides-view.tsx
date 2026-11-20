import Link from 'next/link';
import { Badge, ButtonLink, PageHeader } from '@affluxa/ui';
import {
  GUIDE_GROUPS,
  WORKFLOW_STEPS,
  getGuide,
  guidesByGroup,
  listGuides,
  type Guide,
} from '@/lib/help/guides';
import styles from '@/app/help/help.module.css';

export function HelpHubView() {
  return (
    <div className={styles.page} data-testid="help-hub">
      <section className={styles.hero} aria-labelledby="help-hero-title">
        <div className={styles.heroInner}>
          <p className={styles.eyebrow}>Operator guides</p>
          <h1 id="help-hero-title" className={styles.heroTitle}>
            How Affluxa menus work together
          </h1>
          <p className={styles.heroLede}>
            One page per menu: how to set it up, how traffic and money flow, and which
            screens depend on each other — from campaign creation to invoice upload.
          </p>
          <div className={styles.actions}>
            <ButtonLink href="/help/getting-started" variant="primary">
              Start the playbook
            </ButtonLink>
            <ButtonLink href="/campaigns" variant="secondary">
              Open Campaigns
            </ButtonLink>
          </div>
        </div>
      </section>

      <section aria-labelledby="workflow-title">
        <div className={styles.sectionHead}>
          <h2 id="workflow-title">End-to-end workflow</h2>
          <p>Follow these steps in order for a clean launch. Each card opens the matching guide.</p>
        </div>
        <div className={styles.workflow}>
          {WORKFLOW_STEPS.map((step) => (
            <Link
              key={step.n}
              href={`/help/${step.slug}`}
              className={styles.workflowCard}
            >
              <span className={styles.workflowN} aria-hidden="true">
                {step.n}
              </span>
              <h3 className={styles.workflowTitle}>{step.title}</h3>
              <p className={styles.workflowDetail}>{step.detail}</p>
            </Link>
          ))}
        </div>
      </section>

      {GUIDE_GROUPS.map((group) => {
        const guides = guidesByGroup(group.id);
        if (guides.length === 0) return null;
        return (
          <section key={group.id} aria-labelledby={`group-${group.id}`}>
            <div className={styles.sectionHead}>
              <h2 id={`group-${group.id}`}>{group.label}</h2>
              <p>{group.description}</p>
            </div>
            <div className={styles.guideGrid}>
              {guides.map((guide) => (
                <GuideCard key={guide.slug} guide={guide} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function GuideCard({ guide }: { guide: Guide }) {
  return (
    <Link href={`/help/${guide.slug}`} className={styles.guideCard}>
      <p className={styles.guideCardMeta}>{guide.menuPath}</p>
      <h3 className={styles.guideCardTitle}>{guide.title}</h3>
      <p className={styles.guideCardSummary}>{guide.summary}</p>
      <p className={styles.guideCardCta}>Read guide →</p>
    </Link>
  );
}

export function HelpGuideView({ guide }: { guide: Guide }) {
  const siblings = listGuides().filter((item) => item.group === guide.group);

  return (
    <div className={styles.page} data-testid={`help-guide-${guide.slug}`}>
      <PageHeader
        eyebrow={guide.eyebrow}
        title={guide.title}
        description={guide.summary}
        actions={
          <div className={styles.actions}>
            <ButtonLink href="/help" variant="ghost" size="sm">
              All guides
            </ButtonLink>
            {guide.openHref ? (
              <ButtonLink href={guide.openHref} variant="primary" size="sm">
                Open screen
              </ButtonLink>
            ) : null}
          </div>
        }
      />

      <div className={styles.detailLayout}>
        <div className={styles.stack}>
          <section className={styles.panel} aria-labelledby="setup-title">
            <h2 id="setup-title">How to set up</h2>
            <p className={styles.panelLede}>
              Practical steps on <Badge tone="plum">{guide.menuPath}</Badge>
            </p>
            <ol className={styles.steps}>
              {guide.setup.map((step) => (
                <li key={step.title}>
                  <div>
                    <p className={styles.stepTitle}>{step.title}</p>
                    <p className={styles.stepDetail}>{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className={styles.panel} aria-labelledby="works-title">
            <h2 id="works-title">How it works</h2>
            <p className={styles.panelLede}>
              What this menu owns and how data moves through Affluxa.
            </p>
            <ol className={styles.steps}>
              {guide.howItWorks.map((step) => (
                <li key={step.title}>
                  <div>
                    <p className={styles.stepTitle}>{step.title}</p>
                    <p className={styles.stepDetail}>{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className={styles.panel} aria-labelledby="linked-title">
            <h2 id="linked-title">Linked menus</h2>
            <p className={styles.panelLede}>
              Jump to the guides that feed into — or depend on — this screen.
            </p>
            <ul className={styles.linkList}>
              {guide.linked.map((link) => {
                const target = getGuide(link.slug);
                return (
                  <li key={link.slug}>
                    <Link href={`/help/${link.slug}`}>
                      <strong>{link.label}</strong>
                      <span>
                        {link.why}
                        {target ? ` · ${target.menuPath}` : ''}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          {guide.tips.length > 0 ? (
            <section className={styles.panel} aria-labelledby="tips-title">
              <h2 id="tips-title">Tips</h2>
              <ul className={styles.tips}>
                {guide.tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className={styles.sideSticky} aria-label="Guide sidebar">
          <div className={styles.metaCard}>
            <h2>At a glance</h2>
            <div className={styles.metaRow}>
              <span>Menu</span>
              <strong>{guide.menuPath}</strong>
            </div>
            {guide.openHref ? (
              <div className={styles.metaRow}>
                <span>Admin path</span>
                <strong className="afx-mono">{guide.openHref}</strong>
              </div>
            ) : null}
            <div className={styles.metaRow}>
              <span>Linked guides</span>
              <strong>{guide.linked.length}</strong>
            </div>
          </div>

          <nav className={styles.toc} aria-label="Guides in this group">
            <h2>In this group</h2>
            <ul>
              {siblings.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/help/${item.slug}`}
                    aria-current={item.slug === guide.slug ? 'page' : undefined}
                  >
                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
      </div>
    </div>
  );
}
