'use client';

import { useState } from 'react';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/leads/leads.module.css';

type Row = { id: string; cells: string[] };
export type LeadHistoryTab = {
  key: string;
  label: string;
  /** Column headers; omit for the timeline layout. */
  head?: string[];
  rows: Row[];
  emptyTitle: string;
  emptyDetail: string;
};
export type LeadTimelineItem = { id: string; kind: string; title: string; detail: string; eventId: string; when: string };

/** Timeline + status / payout / filter tables for one lead (all rows pre-formatted on the server). */
export function LeadHistory({ timeline, tabs }: { timeline: LeadTimelineItem[]; tabs: LeadHistoryTab[] }) {
  const [active, setActive] = useState('timeline');
  const all = [{ key: 'timeline', label: 'Timeline', count: timeline.length }, ...tabs.map((tab) => ({ key: tab.key, label: tab.label, count: tab.rows.length }))];
  const tab = tabs.find((item) => item.key === active);

  return (
    <section className={ui.card} aria-labelledby="lead-history">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="lead-history">
          History
        </h2>
        <div className={ui.tabs} role="tablist" aria-label="History">
          {all.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              id={`lead-tab-${item.key}`}
              aria-selected={active === item.key}
              aria-controls="lead-history-panel"
              className={`${ui.tab} ${styles.tabButton}`}
              tabIndex={active === item.key ? 0 : -1}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
                event.preventDefault();
                const index = all.findIndex((entry) => entry.key === active);
                const next = all[(index + (event.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length].key;
                setActive(next);
                document.getElementById(`lead-tab-${next}`)?.focus();
              }}
              onClick={() => setActive(item.key)}
            >
              {item.label}
              <span className={ui.tabCount}>{item.count}</span>
            </button>
          ))}
        </div>
      </div>
      <div id="lead-history-panel" role="tabpanel" aria-labelledby={`lead-tab-${active}`}>
        {active === 'timeline' ? (
          timeline.length ? (
            <ol className={styles.timeline}>
              {timeline.map((item) => (
                <li key={item.id} className={`${styles.timelineItem} ${styles[`kind-${item.kind}`] ?? ''}`}>
                  <span className={styles.timelineDot} aria-hidden="true" />
                  <span className={styles.timelineBody}>
                    <b>{item.title}</b>
                    <span className={ui.sub}>{item.detail}</span>
                    <span className={`${ui.sub} ${ui.mono}`}>{item.eventId}</span>
                  </span>
                  <span className={ui.sub}>{item.when}</span>
                </li>
              ))}
            </ol>
          ) : (
            <div className={ui.emptySm}>
              <b>No history yet</b>
              <p>Events append immutable history.</p>
            </div>
          )
        ) : tab && tab.rows.length ? (
          <div className={styles.scroll}>
            <table className={ui.table}>
              <caption className="afx-visually-hidden">{tab.label}</caption>
              <thead>
                <tr>
                  {tab.head?.map((cell) => (
                    <th key={cell} scope="col">
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tab.rows.map((row) => (
                  <tr key={row.id} className={styles.plainRow}>
                    {row.cells.map((cell, index) => (
                      <td key={index} className={styles.cell}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : tab ? (
          <div className={ui.emptySm}>
            <b>{tab.emptyTitle}</b>
            <p>{tab.emptyDetail}</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
