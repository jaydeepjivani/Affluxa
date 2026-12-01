import ui from '@/app/clear-ui.module.css';
import { DeleteRecordButton } from '@/components/delete-record-button';
import styles from '@/app/portal/notifications/portal-notifications.module.css';
import { OUTCOME_TONE } from '@/lib/whatsapp/notification-log-view';
import type { PortalDeliveryRow } from '@/lib/affiliate-portal/notifications-view';

/** Result pill: Queued / Sent / Delivered / Failed / Not sent. */
export function DeliveryResult({ row }: { row: Pick<PortalDeliveryRow, 'outcome' | 'outcomeLabel'> }) {
  return <span className={`${ui.pill} ${ui[OUTCOME_TONE[row.outcome] ?? 'tone-archived']}`}>{row.outcomeLabel}</span>;
}

/** Compact list for the "Recent notification logs" preview. */
export function PortalDeliveryPreview({ rows }: { rows: PortalDeliveryRow[] }) {
  return (
    <ul className={styles.deliveries}>
      {rows.map((row) => (
        <li key={row.id} className={styles.delivery}>
          <span className={styles.deliveryMain}>
            <b>{row.eventLabel}</b>
            {row.preview ? <span className={`${ui.sub} ${styles.preview}`}>{row.preview}</span> : null}
            <span className={ui.sub}>{row.when}</span>
          </span>
          <DeliveryResult row={row} />
        </li>
      ))}
    </ul>
  );
}

/** Notification logs: a table on wider screens, cards on phones. Read-only (no drawer). */
export function PortalDeliveryTable({ rows }: { rows: PortalDeliveryRow[] }) {
  return (
    <>
      <div className={ui.tableWrap}>
        <table className={`${ui.table} ${styles.logTable}`}>
          <caption className="afx-visually-hidden">WhatsApp messages sent to you</caption>
          <colgroup>
            <col style={{ width: '20%' }} />
            <col style={{ width: '22%' }} />
            <col />
            <col style={{ width: '120px' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Event</th>
              <th scope="col">Message (redacted)</th>
              <th scope="col" className={ui.num}>
                Result
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className={ui.sub}>{row.when}</td>
                <td>
                  <span className={styles.eventCell}>
                    <b className={ui.ellipsis}>{row.eventLabel}</b>
                    <span className={`${ui.sub} ${ui.mono} ${ui.ellipsis}`}>{row.event_type}</span>
                  </span>
                </td>
                <td>
                  <span className={`${ui.sub} ${ui.ellipsis}`} title={row.preview ?? undefined}>
                    {row.preview ?? '—'}
                  </span>
                </td>
                <td className={ui.num}>
                  <span className={ui.actionCluster}>
                    <DeliveryResult row={row} />
                    <DeleteRecordButton resource="message-logs" id={row.id} name={row.eventLabel} kind="message log" />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className={ui.cards} aria-label="WhatsApp messages sent to you">
        {rows.map((row) => (
          <li key={row.id} className={ui.mCard}>
            <span className={ui.mCardTop}>
              <b>{row.eventLabel}</b>
              <DeliveryResult row={row} />
            </span>
            {row.preview ? <span className={`${ui.sub} ${styles.preview}`}>{row.preview}</span> : null}
            <span className={ui.sub}>{row.when}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
