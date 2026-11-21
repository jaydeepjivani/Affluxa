import Link from 'next/link';
import type { AffiliateNotificationSettings } from '@affluxa/shared';
import { requirePortalPage } from '@/lib/affiliate-portal/portal-page';
import {
  getAffiliateNotificationSettings,
  listAffiliateNotificationDeliveries,
  listAffiliateOwnLinks,
} from '@/lib/affiliate-portal/portal-service';
import { formatAffiliateDateTime } from '@/lib/affiliates/affiliate-view';
import { firstName, greetingFor } from '@/lib/format';
import { portalErrorText } from '@/lib/affiliate-portal/postbacks-view';
import {
  NOTIFICATIONS_COPY,
  RECENT_PREVIEW,
  notificationSavedMessage,
  toPortalDeliveryRows,
  toPortalNotificationView,
  type PortalDeliveryRow,
  type PortalNotificationView,
} from '@/lib/affiliate-portal/notifications-view';
import { PortalShell } from '@/components/portal-shell';
import { PortalNotificationForm } from '@/components/portal-notification-form';
import { PortalDeliveryPreview } from '@/components/portal-delivery-table';
import ui from '../../clear-ui.module.css';
import styles from './portal-notifications.module.css';
import { updatePortalNotificationsAction } from './actions';

export type PortalNotificationsParams = { saved?: string; error?: string };

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const PATH = '/portal/notifications';
const LOGS_PATH = '/portal/notifications/logs';

export default async function PortalNotificationsPage({ searchParams }: { searchParams: Promise<PortalNotificationsParams> }) {
  const ctx = await requirePortalPage('affiliate.notifications.manage_self', PATH);
  const affiliateId = ctx.profile.affiliate_id;
  const [params, settings, deliveries, links] = await Promise.all([
    searchParams,
    getAffiliateNotificationSettings(affiliateId),
    listAffiliateNotificationDeliveries(affiliateId),
    listAffiliateOwnLinks(affiliateId).catch(() => null),
  ]);
  const campaignCount = links && links.ok ? links.value.campaigns.length : 0;

  return (
    <PortalNotificationsScreen
      shell={{
        user: ctx.user,
        company: { name: ctx.company.name, detail: `${campaignCount} active campaign${campaignCount === 1 ? '' : 's'} · ${ctx.currency}` },
        brand: ctx.brand,
        greeting: `${greetingFor(ctx.timezone)}, ${firstName(ctx.user.name)}`,
      }}
      params={params}
      settings={settingsView(settings)}
      deliveries={
        deliveries.ok
          ? { ok: true, value: toPortalDeliveryRows(deliveries.value, (iso) => formatAffiliateDateTime(iso, ctx.timezone)) }
          : deliveries
      }
    />
  );
}

/** Drop admin-only fields (suspension reason etc.) before anything reaches the page. */
function settingsView(result: Result<AffiliateNotificationSettings>): Result<PortalNotificationView> {
  return result.ok ? { ok: true, value: toPortalNotificationView(result.value) } : result;
}

export function PortalNotificationsScreen({
  shell,
  params,
  settings,
  deliveries,
}: {
  shell: { user: { name: string; email?: string | null }; company: { name: string; detail?: string }; brand: string; greeting: string };
  params: PortalNotificationsParams;
  settings: Result<PortalNotificationView>;
  /** Already formatted, newest first, capped at DELIVERY_LIMIT (the preview shows the first RECENT_PREVIEW). */
  deliveries: Result<PortalDeliveryRow[]>;
}) {
  const brand = shell.brand || 'Affluxa';
  const saved = notificationSavedMessage(params.saved, settings.ok ? settings.value : null, brand);
  const error = params.error ? portalErrorText(params.error) : null;

  const recent = (
    <section className={ui.card} aria-labelledby="pn-recent">
      <div className={styles.recentHead}>
        <h2 className={ui.cardTitle} id="pn-recent">
          Recent notification logs
        </h2>
        <span className={ui.cardNote}>Latest {RECENT_PREVIEW}</span>
        <Link href={LOGS_PATH} className={`${ui.cardLink} ${styles.viewAll}`}>
          View all notification logs →
        </Link>
      </div>
      {!deliveries.ok ? (
        <div className={ui.errorBox} role="alert">
          <b>Notification logs unavailable</b>
          <p>Your preferences are fine — only the logs couldn’t be loaded.</p>
        </div>
      ) : deliveries.value.length === 0 ? (
        <div className={ui.emptySm}>
          <b>No messages yet.</b>
          <p>WhatsApp messages sent to you show up here.</p>
        </div>
      ) : (
        <PortalDeliveryPreview rows={deliveries.value.slice(0, RECENT_PREVIEW)} />
      )}
      <p className={ui.note}>Only a short, redacted summary of each message is kept — never customer details.</p>
    </section>
  );

  const other = (
    <section className={ui.card} aria-labelledby="pn-other">
      <h2 className={ui.cardTitle} id="pn-other">
        Other notifications
      </h2>
      <div className={styles.links}>
        <Link href="/portal/postbacks" className={styles.linkCard}>
          <b>Postbacks</b>
          <span>Server-to-server, to your own tracker →</span>
        </Link>
        <Link href="/portal/settings" className={styles.linkCard}>
          <b>Account settings</b>
          <span>Region, format and security →</span>
        </Link>
      </div>
    </section>
  );

  return (
    <PortalShell activeHref={PATH} user={shell.user} company={shell.company} brand={shell.brand} greeting={shell.greeting}>
      <div className={ui.page}>
        <header className={ui.header}>
          <div className={ui.headerText}>
            <h1 className={ui.title}>{NOTIFICATIONS_COPY.title}</h1>
            <p className={ui.lede}>{NOTIFICATIONS_COPY.description}</p>
          </div>
          <div className={ui.headerActions}>
            <Link href={LOGS_PATH} className={ui.btn}>
              Notification logs
            </Link>
          </div>
        </header>

        {saved ? (
          <p className={`${ui.banner} ${ui.bannerOk}`} role="status">
            <b>{saved.title}</b>
            <span>{saved.detail}</span>
            <Link href={PATH} className={ui.dismiss}>
              Dismiss
            </Link>
          </p>
        ) : null}

        {!settings.ok ? (
          <>
            <div className={ui.errorBox} role="alert">
              <b>We couldn’t load your notification settings</b>
              <p>Nothing changed — your current preferences still apply. Try again in a moment.</p>
              <p className={ui.sub}>{portalErrorText(settings.error)}</p>
              <Link href={PATH} className={ui.btn} style={{ alignSelf: 'flex-start' }}>
                Retry
              </Link>
            </div>
            <div className={ui.split}>
              <div className={ui.col}>{recent}</div>
              <div className={ui.col}>{other}</div>
            </div>
          </>
        ) : (
          <PortalNotificationForm
            key={settings.value.updated_at}
            action={updatePortalNotificationsAction}
            saved={settings.value}
            brand={brand}
            serverError={error}
            main={recent}
            aside={other}
          />
        )}
      </div>
    </PortalShell>
  );
}
