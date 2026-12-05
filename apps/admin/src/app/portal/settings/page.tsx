import Link from 'next/link';
import { signOut } from '@/app/auth/actions';
import { requirePortalPage } from '@/lib/affiliate-portal/portal-page';
import { getAffiliateNotificationSettings } from '@/lib/affiliate-portal/portal-service';
import { currencyLabel, notificationSummary, type NotificationSummary } from '@/lib/affiliate-portal/profile-view';
import { formatAffiliateDateTime } from '@/lib/affiliates/affiliate-view';
import { PortalShell } from '@/components/portal-shell';
import { loadPortalShellProps, type PortalShellProps } from '../profile/shell-props';
import ui from '../../clear-ui.module.css';
import styles from './page.module.css';

type Action = (formData: FormData) => Promise<void>;
type NotificationResult = { ok: true; value: NotificationSummary } | { ok: false; error: string };

const TONE: Record<NotificationSummary['tone'], string> = { ok: styles.stateOk, warn: styles.stateWarn, bad: styles.stateBad, off: '' };

/**
 * Account-level settings that exist today. There is no affiliate settings backend:
 * region & format come from the portal context (set by Affluxa), WhatsApp preferences are
 * edited on /portal/notifications, and the password lives on /portal/profile.
 */
export default async function PortalSettingsPage() {
  // Same permission as GET /api/affiliate/profile.
  const ctx = await requirePortalPage('affiliate.profile.update_self', '/portal/settings');
  // Read-only summary; editing happens on /portal/notifications.
  const settings = await getAffiliateNotificationSettings(ctx.profile.affiliate_id);

  return (
    <PortalSettingsScreen
      shell={await loadPortalShellProps(ctx)}
      region={{ timezone: ctx.timezone, currency: currencyLabel(ctx.currency), now: formatAffiliateDateTime(new Date().toISOString(), ctx.timezone) }}
      notifications={settings.ok ? { ok: true, value: notificationSummary(settings.value) } : { ok: false, error: settings.error }}
      actions={{ signOut }}
    />
  );
}

export function PortalSettingsScreen({
  shell,
  region,
  notifications,
  actions,
}: {
  shell: PortalShellProps;
  /** Preformatted on the server. */
  region: { timezone: string; currency: string; now: string };
  notifications: NotificationResult;
  actions: { signOut: Action };
}) {
  const product = shell.brand || 'Affluxa';
  return (
    <PortalShell activeHref="/portal/settings" user={shell.user} company={shell.company} brand={shell.brand} greeting={shell.greeting}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>Settings</h1>
            <p className={ui.lede}>Account preferences, security and how {product} reaches you.</p>
          </div>
        </header>

        <div className={ui.split}>
          <div className={ui.col}>
            <section className={ui.card} aria-labelledby="st-wa">
              <div className={ui.cardHead}>
                <h2 className={ui.cardTitle} id="st-wa">
                  WhatsApp notifications
                </h2>
                <Link href="/portal/notifications" className={`${ui.cardLink} ${ui.pushRight}`}>
                  Manage →
                </Link>
              </div>
              {notifications.ok ? (
                <>
                  <Link href="/portal/notifications" className={`${styles.state} ${TONE[notifications.value.tone]}`}>
                    <b>{notifications.value.title}</b>
                    <span>{notifications.value.detail}</span>
                  </Link>
                  <dl className={ui.kv}>
                    <dt>Number</dt>
                    <dd className={ui.mono}>{notifications.value.number}</dd>
                    <dt>Events</dt>
                    <dd>{notifications.value.events}</dd>
                  </dl>
                </>
              ) : (
                <div className={ui.emptySm} role="alert">
                  <b>We couldn&apos;t load your notification settings</b>
                  <p>Nothing changed — your current preferences still apply. Try again in a moment.</p>
                </div>
              )}
            </section>

            <section className={ui.card} aria-labelledby="st-other">
              <h2 className={ui.cardTitle} id="st-other">
                Other notifications
              </h2>
              <ul className={styles.rows}>
                <li>
                  <Link href="/portal/postbacks" className={styles.row}>
                    <span className={styles.rowText}>
                      <b>Postbacks</b>
                      <span>Server-to-server, to your own tracker</span>
                    </span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
              </ul>
            </section>
          </div>

          <div className={ui.col}>
            <section className={ui.card} aria-labelledby="st-region">
              <div className={ui.cardHead}>
                <h2 className={ui.cardTitle} id="st-region">
                  Region &amp; format
                </h2>
                <span className={`${styles.lock} ${ui.pushRight}`}>
                  <span aria-hidden="true">🔒</span> Set by {product}
                </span>
              </div>
              <dl className={ui.kv}>
                <dt>Timezone</dt>
                <dd>{region.timezone}</dd>
                <dt>Currency</dt>
                <dd>{region.currency}</dd>
                <dt>Local time now</dt>
                <dd>{region.now}</dd>
              </dl>
              <p className={ui.note}>Dashboard periods and invoices use these settings so your numbers match {product}&apos;s. Ask your account manager if they look wrong.</p>
            </section>

            <section className={ui.card} aria-labelledby="st-security">
              <h2 className={ui.cardTitle} id="st-security">
                Security
              </h2>
              <ul className={styles.rows}>
                <li>
                  <Link href="/portal/profile#password" className={styles.row}>
                    <span className={styles.rowText}>
                      <b>Change password</b>
                      <span>On your Profile</span>
                    </span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
                <li className={styles.row}>
                  <span className={styles.rowText}>
                    <b>Sign out</b>
                    <span>Ends your session in this browser.</span>
                  </span>
                  <form action={actions.signOut}>
                    <button type="submit" className={`${ui.btn} ${ui.btnSm}`}>
                      Sign out
                    </button>
                  </form>
                </li>
              </ul>
            </section>
          </div>
        </div>
      </div>
    </PortalShell>
  );
}
