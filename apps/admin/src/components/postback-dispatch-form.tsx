'use client';
import { SearchSelect } from '@affluxa/ui';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { LEAD_STATUSES, POSTBACK_EVENTS, type PostbackConfig } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/postbacks/postbacks.module.css';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';
import { OUTCOME_TONE, POSTBACK_STATUS_TONE, dispatchPreview, templateParts } from '@/lib/postbacks/postback-view';

export type DispatchRecentAttempt = { id: string; outcome: string; summary: string; when: string };

/** Calls onSuccess when a submission finishes (pending true → false) without an ?error=. */
function SettleWatcher({ error, onSuccess }: { error?: string; onSuccess: () => void }) {
  const { pending } = useFormStatus();
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !pending && !error) onSuccess();
    was.current = pending;
  }, [pending, error, onSuccess]);
  return null;
}

function DispatchButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Dispatching…' : 'Dispatch'}
    </button>
  );
}

/**
 * Manual test dispatch. Posts the same fields as before to dispatchPostbackAction;
 * shows the selected configuration, what the dispatcher will do, and recent attempts.
 */
export function PostbackDispatchForm({
  action,
  configs,
  recent = {},
  names = {},
  defaults = {},
  error,
}: {
  action: (formData: FormData) => Promise<void>;
  configs: readonly PostbackConfig[];
  /** Latest attempts per config id, pre-formatted on the server. */
  recent?: Record<string, DispatchRecentAttempt[]>;
  /** Affiliate / campaign names by id. */
  names?: Record<string, string>;
  /** Prefill from the URL (e.g. "Re-run" from the logs). */
  defaults?: { config?: string; event_type?: string; external_lead_id?: string };
  /** Current ?error= value; the Event ID is kept for a retry when the dispatch failed. */
  error?: string;
}) {
  const [configId, setConfigId] = useState(
    configs.some((c) => c.id === defaults.config) ? defaults.config! : configs[0]?.id ?? '',
  );
  const [eventType, setEventType] = useState(
    (POSTBACK_EVENTS as readonly string[]).includes(defaults.event_type ?? '') ? defaults.event_type! : 'lead.sold',
  );
  const [eventId, setEventId] = useState('');
  const [externalLeadId, setExternalLeadId] = useState(defaults.external_lead_id ?? '');
  const [clickId, setClickId] = useState('');
  const [payout, setPayout] = useState('');
  const [currency, setCurrency] = useState('');
  const [leadStatus, setLeadStatus] = useState('');

  const clearEventId = useCallback(() => setEventId(''), []);

  const config = configs.find((c) => c.id === configId) ?? null;
  const plan = dispatchPreview(config, eventType, leadStatus);
  const attempts = (config && recent[config.id]) || [];

  return (
    <div className={ui.split}>
      <form action={action} onReset={keepControlledValues} className={ui.card} aria-labelledby="pd-title">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="pd-title">
            Test dispatch
          </h2>
          <span className={ui.cardNote}>* required</span>
        </div>
        <div className={ui.grid2}>
          <label className={ui.field} htmlFor="pd-config">
            Postback config *
            <SearchSelect id="pd-config" name="postback_config_id" required value={configId} onChange={(e) => setConfigId(e.target.value)} className={ui.input}>
              {configs.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </SearchSelect>
          </label>
          <label className={ui.field} htmlFor="pd-event">
            Event type
            <SearchSelect id="pd-event" name="event_type" value={eventType} onChange={(e) => setEventType(e.target.value)} className={ui.input}>
              {POSTBACK_EVENTS.map((event) => (
                <option key={event} value={event}>
                  {event}
                </option>
              ))}
            </SearchSelect>
          </label>
          <label className={ui.field} htmlFor="pd-event-id">
            <span className={ui.fieldLabel}>
              Event ID *
              <button
                type="button"
                className={styles.inlineBtn}
                onClick={() => setEventId(`manual_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`)}
              >
                Generate
              </button>
            </span>
            <input id="pd-event-id" name="event_id" required value={eventId} onChange={(e) => setEventId(e.target.value)} className={`${ui.input} ${ui.inputMono}`} />
            <span className={ui.fieldHint}>Reusing an ID that already succeeded is logged as a duplicate.</span>
          </label>
          <label className={ui.field} htmlFor="pd-lead">
            External lead ID
            <input id="pd-lead" name="external_lead_id" value={externalLeadId} onChange={(e) => setExternalLeadId(e.target.value)} className={`${ui.input} ${ui.inputMono}`} />
          </label>
          <label className={ui.field} htmlFor="pd-click">
            Click ID
            <input id="pd-click" name="click_id" value={clickId} onChange={(e) => setClickId(e.target.value)} className={`${ui.input} ${ui.inputMono}`} />
          </label>
          <div className={ui.grid2}>
            <label className={ui.field} htmlFor="pd-payout">
              Payout
              <input id="pd-payout" name="payout" value={payout} onChange={(e) => setPayout(e.target.value)} inputMode="decimal" className={`${ui.input} ${ui.inputMono}`} />
            </label>
            <label className={ui.field} htmlFor="pd-currency">
              Currency
              <input id="pd-currency" name="currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className={`${ui.input} ${ui.inputMono}`} />
            </label>
          </div>
          <label className={ui.field} htmlFor="pd-status">
            Lead status
            <SearchSelect id="pd-status" name="status" value={leadStatus} onChange={(e) => setLeadStatus(e.target.value)} className={ui.input}>
              <option value="">Not set</option>
              {LEAD_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </SearchSelect>
            <span className={ui.fieldHint}>Used when the postback is limited to specific statuses.</span>
          </label>
        </div>
        <div className={`${styles.plan} ${plan.fires ? styles.planFires : styles.planSkips}`} role="status">
          <b>{plan.title}</b>
          <span>{plan.detail}</span>
        </div>
        {/* A recorded dispatch used this event ID; clear it so the next run isn't a duplicate. */}
        <SettleWatcher error={error} onSuccess={clearEventId} />
        <div className={ui.formFoot}>
          <DispatchButton />
          <span className={`${ui.note} ${ui.pushRight}`}>Sends one real request and records it in the dispatch logs.</span>
        </div>
      </form>

      <div className={ui.col}>
        {config ? (
          <section className={ui.card} aria-labelledby="pd-config-title">
            <div className={ui.cardHead}>
              <h2 className={ui.cardTitle} id="pd-config-title">
                {config.name}
              </h2>
              <span className={`${ui.pill} ${ui[POSTBACK_STATUS_TONE[config.status] ?? 'tone-archived']}`}>{config.status}</span>
            </div>
            <span className={ui.sub}>
              {names[config.affiliate_id] ?? `${config.affiliate_id.slice(0, 8)}…`} ·{' '}
              {config.campaign_id ? names[config.campaign_id] ?? `${config.campaign_id.slice(0, 8)}…` : 'All campaigns'}
            </span>
            <p className={styles.template}>
              <span className={styles.method}>{config.http_method}</span>
              {templateParts(config.url_template).map((part, index) => (
                <span key={index} className={part.macro ? styles.macro : undefined}>
                  {part.text}
                </span>
              ))}
            </p>
            <span className={styles.events}>
              <span className={ui.sub}>Fires on</span>
              {config.fire_on.map((event) => (
                <span key={event} className={`${ui.chip} ${event === eventType ? ui.chipAcc : ''}`}>
                  {event}
                </span>
              ))}
              {(config.fire_on_status ?? []).map((status) => (
                <span key={status} className={`${ui.chip} ${status === leadStatus ? ui.chipAcc : ''}`}>
                  {status}
                </span>
              ))}
            </span>
          </section>
        ) : null}
        <section className={ui.card} aria-labelledby="pd-recent">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="pd-recent">
              Recent attempts
            </h2>
            {config ? (
              <Link className={ui.cardLink} href={`/postbacks/logs?config=${config.id}`}>
                All logs →
              </Link>
            ) : null}
          </div>
          {attempts.length ? (
            <ul className={styles.recent}>
              {attempts.map((attempt) => (
                <li key={attempt.id} className={styles.recentRow}>
                  <span className={`${ui.pill} ${ui[OUTCOME_TONE[attempt.outcome] ?? 'tone-archived']}`}>{attempt.outcome}</span>
                  <span className={`${ui.sub} ${ui.ellipsis}`}>{attempt.summary}</span>
                  <span className={ui.sub}>{attempt.when}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={ui.note}>No attempts for this postback yet.</p>
          )}
        </section>
      </div>
    </div>
  );
}
