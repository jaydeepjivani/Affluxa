'use client';

import { useRef, useState, type ReactNode } from 'react';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/reports/reports.module.css';

/** Report tabs; panels stay mounted (hidden) so their content is server-rendered once. */
export function ReportTabs({
  tabs,
  initial,
}: {
  tabs: Array<{ id: string; label: string; sub?: string; content: ReactNode }>;
  /** Tab id from the URL, so filters keep the reader on the same report. */
  initial?: string;
}) {
  const [active, setActive] = useState(tabs.some((tab) => tab.id === initial) ? initial : tabs[0]?.id);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  function onKey(event: React.KeyboardEvent, index: number) {
    const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = tabs[(index + delta + tabs.length) % tabs.length];
    setActive(next.id);
    refs.current[next.id]?.focus();
  }
  return (
    <>
      <div className={styles.reportTabs} role="tablist" aria-label="Report">
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[tab.id] = el;
            }}
            type="button"
            role="tab"
            id={`rep-tab-${tab.id}`}
            aria-controls={`rep-panel-${tab.id}`}
            aria-selected={active === tab.id}
            tabIndex={active === tab.id ? 0 : -1}
            className={styles.reportTab}
            onClick={() => setActive(tab.id)}
            onKeyDown={(event) => onKey(event, index)}
          >
            <b>{tab.label}</b>
            {tab.sub ? <span>{tab.sub}</span> : null}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} id={`rep-panel-${tab.id}`} role="tabpanel" aria-labelledby={`rep-tab-${tab.id}`} hidden={active !== tab.id} className={styles.panel}>
          {tab.content}
        </div>
      ))}
    </>
  );
}

export type CatalogMetric = {
  id: string;
  name: string;
  source: string;
  formula: string;
  dedupe: string;
  affiliate_visible: boolean;
};

/** Metric catalog with search, source filter and an affiliate-visible toggle; rows expand to formula and dedupe. */
export function MetricCatalog({ metrics }: { metrics: CatalogMetric[] }) {
  const [q, setQ] = useState('');
  const [source, setSource] = useState('');
  const [affOnly, setAffOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const sources = [...new Set(metrics.map((m) => m.source))].sort();
  const needle = q.trim().toLowerCase();
  const shown = metrics.filter(
    (m) =>
      (!source || m.source === source) &&
      (!affOnly || m.affiliate_visible) &&
      (!needle || `${m.id} ${m.name} ${m.source} ${m.formula}`.toLowerCase().includes(needle)),
  );

  return (
    <section className={ui.card} aria-labelledby="rep-catalog">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="rep-catalog">
          Metric catalog ({metrics.length} definitions)
        </h2>
      </div>
      <div className={styles.catalogFilters}>
        <label className={styles.box}>
          <span>Search</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Metric, ID or formula" />
        </label>
        <div className={styles.sourceChips} role="group" aria-label="Source">
          {['', ...sources].map((s) => (
            <button key={s || 'all'} type="button" aria-pressed={source === s} onClick={() => setSource(s)}>
              {s || 'All sources'}
            </button>
          ))}
        </div>
        <label className={styles.check}>
          <input type="checkbox" checked={affOnly} onChange={(e) => setAffOnly(e.target.checked)} />
          Affiliate visible only
        </label>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className={ui.table} style={{ minWidth: 560 }}>
          <caption className="afx-visually-hidden">Metric catalog</caption>
          <thead>
            <tr>
              <th scope="col">ID</th>
              <th scope="col">Name</th>
              <th scope="col">Source</th>
              <th scope="col">Affiliate visible</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((metric) => (
              <FragmentRow key={metric.id} metric={metric} expanded={open === metric.id} onToggle={() => setOpen(open === metric.id ? null : metric.id)} />
            ))}
          </tbody>
        </table>
      </div>
      {shown.length === 0 ? <p className={ui.note}>No metrics match.</p> : null}
    </section>
  );
}

function FragmentRow({ metric, expanded, onToggle }: { metric: CatalogMetric; expanded: boolean; onToggle: () => void }) {
  return (
    <>
      <tr className={expanded ? ui.rowActive : undefined}>
        <td>
          <button type="button" className={`${ui.rowButton} ${styles.metricId}`} aria-expanded={expanded} onClick={onToggle}>
            {metric.id}
          </button>
        </td>
        <td>{metric.name}</td>
        <td>
          <span className={ui.chip}>{metric.source}</span>
        </td>
        <td>{metric.affiliate_visible ? 'yes' : 'no'}</td>
      </tr>
      {expanded ? (
        <tr className={styles.detailRow}>
          <td colSpan={4}>
            <dl className={ui.kv}>
              <dt>Formula</dt>
              <dd className={ui.mono}>{metric.formula}</dd>
              <dt>Dedupe</dt>
              <dd>{metric.dedupe}</dd>
            </dl>
          </td>
        </tr>
      ) : null}
    </>
  );
}
