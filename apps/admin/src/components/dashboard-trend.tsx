'use client';

import { useState } from 'react';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/dashboard/dashboard.module.css';

export type LeadMetric = 'sent' | 'accepted' | 'sold' | 'filtered';
export type TotalCard = { key: LeadMetric | 'payout'; label: string; value: string; hint: string };
export type TrendPoint = {
  date: string;
  label: string;
  values: Record<LeadMetric, number> & { payout: number };
  formatted: Record<LeadMetric, string> & { payout: string };
};

const SERIES: Array<{ key: LeadMetric; label: string; color: string }> = [
  { key: 'sent', label: 'Leads sent', color: 'var(--p-acc)' },
  { key: 'accepted', label: 'Accepted', color: 'color-mix(in oklch, var(--p-acc) 55%, var(--p-ok))' },
  { key: 'sold', label: 'Sold', color: 'var(--p-ok)' },
  { key: 'filtered', label: 'Filtered', color: 'var(--p-bad)' },
];

/** Hover card for one day: every lead count, already formatted. */
export function LeadChartTooltip({ point }: { point: TrendPoint }) {
  return (
    <div className={styles.tip} role="tooltip">
      <b>{point.label}</b>
      <ul>
        {SERIES.map((series) => (
          <li key={series.key}>
            <i style={{ background: series.color }} aria-hidden="true" />
            <span>{series.label}</span>
            <strong>{point.formatted[series.key]}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Lead totals and a daily chart of sent, accepted, sold and filtered. */
export function DashboardTrend({ totals, points, range }: { totals: TotalCard[]; points: TrendPoint[]; range: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.flatMap((point) => SERIES.map((series) => point.values[series.key])));
  const shown = hover != null ? points[hover] : null;

  return (
    <>
      <section className={ui.card} aria-labelledby="dash-totals">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="dash-totals">
            Lead totals
          </h2>
          <span className={ui.cardNote}>{range}</span>
        </div>
        <div className={styles.totals}>
          {totals.map((total) => (
            <div key={total.key} className={`${styles.total} ${total.key === 'payout' ? styles.totalHero : ''}`}>
              <span>{total.label}</span>
              <b>{total.value}</b>
              <small>{total.hint}</small>
            </div>
          ))}
        </div>
      </section>

      <section className={ui.card} aria-labelledby="dash-chart">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="dash-chart">
            Leads over time
          </h2>
          <span className={ui.cardNote}>{shown ? shown.label : 'Hover a day'}</span>
        </div>
        {points.length > 1 ? (
          <>
            <div
              className={styles.chart}
              role="img"
              aria-label={`Leads sent, accepted, sold and filtered per day, last ${points.length} days`}
              onMouseLeave={() => setHover(null)}
            >
              {points.map((point, index) => (
                <div
                  key={point.date}
                  className={styles.barCol}
                  onMouseEnter={() => setHover(index)}
                  onFocus={() => setHover(index)}
                  onBlur={() => setHover(null)}
                  tabIndex={0}
                >
                  <span className={styles.barGroup}>
                    {SERIES.map((series) => (
                      <span
                        key={series.key}
                        className={`${styles.bar} ${hover === index ? styles.barOn : ''}`}
                        style={{
                          height: `${Math.max(2, (point.values[series.key] / max) * 100)}%`,
                          background: series.color,
                        }}
                      />
                    ))}
                  </span>
                  {hover === index ? <LeadChartTooltip point={point} /> : null}
                </div>
              ))}
            </div>
            <ul className={styles.legend} aria-hidden="true">
              {SERIES.map((series) => (
                <li key={series.key}>
                  <span className={styles.swatch} style={{ background: series.color }} />
                  {series.label}
                </li>
              ))}
            </ul>
            <div className={styles.ticks} aria-hidden="true">
              <span>{points[0].label}</span>
              <span>{points[points.length - 1].label}</span>
            </div>
            <details className={styles.tableDetails}>
              <summary>Daily trend table</summary>
              <div style={{ overflowX: 'auto' }}>
                <table className={ui.table} style={{ minWidth: 480 }}>
                  <caption className="afx-visually-hidden">Daily trend</caption>
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Sent</th>
                      <th scope="col">Accepted</th>
                      <th scope="col">Sold</th>
                      <th scope="col">Filtered</th>
                      <th scope="col">Payout</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...points].reverse().map((point) => (
                      <tr key={point.date}>
                        <td>{point.label}</td>
                        <td>{point.formatted.sent}</td>
                        <td>{point.formatted.accepted}</td>
                        <td>{point.formatted.sold}</td>
                        <td>{point.formatted.filtered}</td>
                        <td>{point.formatted.payout}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        ) : (
          <p className={ui.note}>Not enough days in this period for a trend yet.</p>
        )}
      </section>
    </>
  );
}
