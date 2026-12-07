import Link from 'next/link';
import type { ReactNode } from 'react';
import { POSTBACK_EVENTS, POSTBACK_MACROS, TRACKING_MACRO_GUIDANCE } from '@affluxa/shared';
import { requirePortalPage } from '@/lib/affiliate-portal/portal-page';
import { PORTAL_INVOICE_STATUS_LABEL } from '@/lib/affiliate-portal/invoices-view';
import { resolveRequestHostBrand } from '@/lib/system/host-brands';
import { getSystemSettings } from '@/lib/system/settings-service';
import { PortalShell } from '@/components/portal-shell';
import { loadPortalShellProps, type PortalShellProps } from '../profile/shell-props';
import ui from '../../clear-ui.module.css';
import styles from './page.module.css';

type HelpContact = { email: string | null; phone: string | null; website: string | null };

const HELP_LINKS = [
  { href: '/portal/dashboard', label: 'Dashboard', detail: 'Leads, sales and payouts per period' },
  { href: '/portal/links', label: 'Links', detail: 'Tracking links for your campaigns' },
  { href: '/portal/postbacks', label: 'Postbacks', detail: 'Send conversions to your tracker' },
  { href: '/portal/invoices', label: 'Invoices', detail: 'Statements, uploads and payments' },
  { href: '/portal/notifications', label: 'Notifications', detail: 'WhatsApp alerts' },
  { href: '/portal/profile', label: 'Profile', detail: 'Display name and password' },
  { href: '/portal/settings', label: 'Settings', detail: 'Region, security, notifications' },
] as const;

const INVOICE_FLOW = ['awaiting_upload', 'uploaded', 'under_review', 'approved', 'paid'] as const;

async function loadContact(): Promise<HelpContact> {
  try {
    const [settings, brand] = await Promise.all([getSystemSettings(), resolveRequestHostBrand()]);
    return {
      email: brand?.support_email ?? settings.support_email,
      phone: brand?.support_phone ?? settings.support_phone,
      website: settings.website_url,
    };
  } catch {
    return { email: null, phone: null, website: null };
  }
}

export default async function PortalHelpPage() {
  // Same permission as GET /api/affiliate/profile (every active affiliate has it).
  const ctx = await requirePortalPage('affiliate.profile.update_self', '/portal/help');
  const contact = await loadContact();
  return (
    <PortalHelpScreen
      shell={await loadPortalShellProps(ctx)}
      timezone={ctx.timezone}
      contact={contact}
    />
  );
}

function Faq({ id, question, children }: { id: string; question: string; children: ReactNode }) {
  return (
    <li>
      <details id={id}>
        <summary>{question}</summary>
        <div className={styles.answer}>{children}</div>
      </details>
    </li>
  );
}

export function PortalHelpScreen({ shell, timezone, contact }: { shell: PortalShellProps; timezone: string; contact: HelpContact }) {
  const product = shell.brand || 'Affluxa';
  return (
    <PortalShell activeHref="/portal/help" user={shell.user} company={shell.company} brand={shell.brand} greeting={shell.greeting}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Help</h1>
            <p className={ui.lede}>How the partner portal works: your numbers, links, postbacks, invoices and notifications.</p>
          </div>
        </header>

        <div className={ui.split}>
          <section className={ui.card} aria-labelledby="help-faq">
            <h2 className={ui.cardTitle} id="help-faq">
              Frequently asked questions
            </h2>
            <ul className={styles.faq}>
              <Faq id="data" question="What data does the portal show?">
                <p>
                  Only aggregates for your own company: leads sent, accepted, sold and filtered, sell rate and payouts per period — in total and broken down by campaign, landing page and sub source. Periods follow the timezone {product} set for you ({timezone}).
                </p>
                <p>
                  The portal never shows lead details — no names, contact data or form answers. Those stay with {product} and the buyers.
                </p>
              </Faq>
              <Faq id="links" question="How do tracking links, click_id and sub IDs work?">
                <p>Each active campaign assigned to you has its own tracking link on the Links page. Send your traffic to that link so {product} can attribute the leads to you.</p>
                <ul>
                  {TRACKING_MACRO_GUIDANCE.map((line) => (
                    <li key={line}>
                      {line.includes(' — ') ? (
                        <>
                          <code>{line.split(' — ')[0]}</code> — {line.split(' — ').slice(1).join(' — ')}
                        </>
                      ) : (
                        line
                      )}
                    </li>
                  ))}
                </ul>
                <p>Use sub IDs for your own placements or creatives; they come back to you in postbacks.</p>
              </Faq>
              <Faq id="postbacks" question="What are postbacks and which macros can I use?">
                <p>A postback is a server-to-server call from {product} to your own tracker when something happens to one of your leads. Add a URL on the Postbacks page and choose the events it fires for:</p>
                <div className={ui.chips}>
                  {POSTBACK_EVENTS.map((event) => (
                    <span key={event} className={ui.chip}>
                      <code>{event}</code>
                    </span>
                  ))}
                </div>
                <p>
                  You can also limit a postback to specific lead statuses (sold, rejected, and the rest). Leave that empty to fire for every status of the selected events. Status changed is the event that can carry more than one status.
                </p>
                <p>Put macros in the URL; {product} replaces them (URL-encoded) when it sends the call:</p>
                <div className={ui.chips}>
                  {POSTBACK_MACROS.map((macro) => (
                    <span key={macro} className={ui.chip}>
                      <code>{macro}</code>
                    </span>
                  ))}
                </div>
                <p>
                  For example <code>https://tracker.example/pb?cid={'{click_id}'}&amp;payout={'{payout}'}&amp;s1={'{sub1}'}</code>. The Postbacks page also lists recent delivery attempts and their results.
                </p>
              </Faq>
              <Faq id="invoices" question="How do invoices work?">
                <p>
                  At the start of each month {product} creates a settlement statement for the leads sold in the month before. You then upload your own tax invoice for that amount, quoting the invoice reference.
                </p>
                <ul>
                  <li>PDF, PNG or JPEG only, up to 10 MB, one file per period. The filename must not contain a folder path.</li>
                  <li>You can upload while the invoice is waiting for an upload, already uploaded, or rejected — not once it is in review, approved or paid.</li>
                  <li>If {product} rejects an invoice you see the reason and can upload a corrected one.</li>
                  <li>Documents are private to you and {product} admins.</li>
                </ul>
                <p>
                  Statuses:{' '}
                  {INVOICE_FLOW.map((status, i) => (
                    <span key={status}>
                      {i ? ' → ' : ''}
                      <b>{PORTAL_INVOICE_STATUS_LABEL[status]}</b>
                    </span>
                  ))}
                  , or <b>{PORTAL_INVOICE_STATUS_LABEL.rejected}</b> when a corrected invoice is required. Payment then moves from pending to processing to paid.
                </p>
              </Faq>
              <Faq id="notifications" question="When do I get WhatsApp notifications?">
                <ul>
                  <li>Notifications are opt-in: turn them on and add your number in international (E.164) format, e.g. +31612345678.</li>
                  <li>Messages start only once your number is verified.</li>
                  <li>{product} can suspend notifications for an account; a suspension always overrides your preference.</li>
                  <li>Messages never include lead personal data.</li>
                </ul>
              </Faq>
              <Faq id="account" question="How do I change my details or password?">
                <p>
                  Change your display name and password on your Profile. Your sign-in email and company details (name, legal name, company email, address) are managed by {product} — ask your account manager to change them.
                </p>
              </Faq>
            </ul>
          </section>

          <div className={ui.col}>
            <section className={ui.card} aria-labelledby="help-contact">
              <h2 className={ui.cardTitle} id="help-contact">
                Contact
              </h2>
              <div className={styles.contact}>
                <p className={ui.note}>Questions about payouts, campaigns or your account? Your {product} account manager can help.</p>
                {contact.email || contact.phone || contact.website ? (
                  <dl className={ui.kv}>
                    {contact.email ? (
                      <>
                        <dt>Email</dt>
                        <dd>
                          <a href={`mailto:${contact.email}`}>{contact.email}</a>
                        </dd>
                      </>
                    ) : null}
                    {contact.phone ? (
                      <>
                        <dt>Phone</dt>
                        <dd>
                          <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}>{contact.phone}</a>
                        </dd>
                      </>
                    ) : null}
                    {contact.website ? (
                      <>
                        <dt>Website</dt>
                        <dd>
                          <a href={contact.website} target="_blank" rel="noreferrer">
                            {contact.website}
                          </a>
                        </dd>
                      </>
                    ) : null}
                  </dl>
                ) : (
                  <p className={ui.note}>Reach out to your account manager through your usual contact at {product}.</p>
                )}
              </div>
            </section>

            <section className={ui.card} aria-labelledby="help-links">
              <h2 className={ui.cardTitle} id="help-links">
                Quick links
              </h2>
              <ul className={styles.links}>
                {HELP_LINKS.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className={styles.link}>
                      <b>{link.label}</b>
                      <span>{link.detail}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </PortalShell>
  );
}
