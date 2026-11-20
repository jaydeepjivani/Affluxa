'use client';

import { useState } from 'react';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/dashboard/dashboard.module.css';

export type MetricKey = 'payout' | 'sent' | 'accepted' | 'sold';
export type TotalCard = { key: MetricKey | 'filtered'; label: string; value: string; hint: string };
export type TrendPoint = { date: string; label: string; values: Record<MetricKey, number>; formatted: Record<MetricKey, string> };

const CHARTABLE: MetricKey[] = ['payout', 'sent', 'accepted', 'sold'];

/** Lead totals; clicking a chartable total switches the daily chart below to that metric. */
export function DashboardTrend({ totals, points, range }: { totals: TotalCard[]; points: TrendPoint[]; range: string }) {
  const [metric, setMetric] = useState<MetricKey>('sent');
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.values[metric]));
  const label = totals.find((t) => t.key === metric)?.label ?? metric;
  const shown = hover != null ? points[hover] : points[points.length - 1];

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
          {totals.map((total) => {
            const chartable = (CHARTABLE as string[]).includes(total.key);
            return chartable ? (
              <button
                key={total.key}
                type="button"
                className={`${styles.total} ${total.key === 'payout' ? styles.totalHero : ''}`}
                aria-pressed={metric === total.key}
                onClick={() => setMetric(total.key as MetricKey)}
              >
                <span>{total.label}</span>
                <b>{total.value}</b>
                <small>{total.hint}</small>
              </button>
            ) : (
              <div key={total.key} className={styles.total}>
                <span>{total.label}</span>
                <b>{total.value}</b>
                <small>{total.hint}</small>
              </div>
            );
          })}
        </div>
      </section>

      <section className={ui.card} aria-labelledby="dash-chart">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="dash-chart">
            {label} over time
          </h2>
          <span className={ui.cardNote} aria-live="polite">
            {shown ? `${shown.label}: ${shown.formatted[metric]}` : ''}
          </span>
        </div>
        {points.length > 1 ? (
          <>
            <div className={styles.chart} role="img" aria-label={`${label} per day, last ${points.length} days`} onMouseLeave={() => setHover(null)}>
              {points.map((point, index) => (
                <div
                  key={point.date}
                  className={styles.barCol}
                  onMouseEnter={() => setHover(index)}
                  onFocus={() => setHover(index)}
                  title={`${point.label}: ${point.formatted[metric]}`}
                >
                  <span className={`${styles.bar} ${hover === index ? styles.barOn : ''}`} style={{ height: `${Math.max(2, (point.values[metric] / max) * 100)}%` }} />
                </div>
              ))}
            </div>
            <div className={styles.ticks} aria-hidden="true">
              <span>{points[0].label}</span>
              <span>{points[points.length - 1].label}</span>
            </div>
            <details className={styles.tableDetails}>
              <summary>Daily trend table</summary>
              <div style={{ overflowX: 'auto' }}>
                <table className={ui.table} style={{ minWidth: 420 }}>
                  <caption className="afx-visually-hidden">Daily trend</caption>
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Sent</th>
                      <th scope="col">Accepted</th>
                      <th scope="col">Sold</th>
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
