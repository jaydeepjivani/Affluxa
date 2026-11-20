'use client';

import { useState } from 'react';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/rotators/rotators.module.css';
import { simulateRouting, type SimulatedClick } from '@/lib/rotators/rotator-view';
import { swatch, type DestinationRow } from '@/components/rotator-destinations';

/** Simulates the next 12 clicks with the /r/ endpoint's smooth weighted round robin (no side effects). */
export function RotatorRoutingPreview({
  destinations,
  rotatorStatus = 'active',
  capsKnown = true,
}: {
  destinations: DestinationRow[];
  /** /r/ only routes for active rotators; others get rotator_inactive. */
  rotatorStatus?: string;
  /** False when today's accepted counts couldn't be loaded (caps then unknown). */
  capsKnown?: boolean;
}) {
  const [result, setResult] = useState<{ ok: true; clicks: SimulatedClick[] } | { ok: false; error: string } | null>(null);
  const colorOf = new Map(destinations.map((d, i) => [d.id, swatch(i)]));

  function run() {
    if (rotatorStatus !== 'active') {
      setResult({ ok: false, error: `This rotator is ${rotatorStatus}, so /r/ returns rotator_inactive and routes nothing. Activate it to route clicks.` });
      return;
    }
    const accepted = new Map(destinations.map((d) => [d.id, d.accepted ?? 0]));
    setResult(simulateRouting(destinations as never, accepted, 12));
  }

  const summary =
    result && result.ok
      ? [...result.clicks.reduce((map, c) => map.set(c.label, (map.get(c.label) ?? 0) + 1), new Map<string, number>())]
          .map(([label, n]) => `${label} ${n}`)
          .join(' · ')
      : '';

  return (
    <section className={ui.card} aria-labelledby="rr-title">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="rr-title">
          Routing preview
        </h2>
        <button type="button" className={`${ui.btn} ${ui.btnSm} ${ui.pushRight}`} onClick={run} disabled={!destinations.length}>
          Simulate next 12 clicks
        </button>
      </div>
      <p className={ui.note}>Smooth weighted round robin over eligible destinations — the same order the /r/ endpoint uses. Nothing is sent or logged.</p>
      {!capsKnown ? (
        <p className={styles.warn}>
          <b>Caps unknown</b>
          <span>Today’s accepted counts couldn’t be loaded, so the preview assumes no destination is capped.</span>
        </p>
      ) : null}
      <div aria-live="polite">
        {result && !result.ok ? (
          <p className={styles.bad}>
            <b>{rotatorStatus !== 'active' ? 'Not routing' : 'No destination'}</b>
            <span>{result.error}</span>
          </p>
        ) : null}
        {result && result.ok ? (
          <>
            <ol className={styles.sim}>
              {result.clicks.map((click) => (
                <li key={click.n} className={click.fallback ? styles.simFallback : undefined} title={click.fallback ? `${click.label} (fallback)` : click.label}>
                  <b style={{ background: colorOf.get(click.id) }}>{click.n}</b>
                  {click.label}
                </li>
              ))}
            </ol>
            <p className={ui.note}>{summary}</p>
          </>
        ) : null}
      </div>
    </section>
  );
}
