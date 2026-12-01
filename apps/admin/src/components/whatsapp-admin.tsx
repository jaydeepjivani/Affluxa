'use client';
import { SearchSelect } from '@affluxa/ui';

import Link from 'next/link';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import {
  APPROVED_WHATSAPP_MACROS,
  NOTIFICATION_TEMPLATE_STATUSES,
  previewNotificationTemplate,
  validateNotificationRuleWrite,
  validateNotificationTemplateWrite,
} from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import { DeleteRecordButton } from '@/components/delete-record-button';
import styles from '@/app/whatsapp/messaging.module.css';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';
import { OUTCOME_TONE, outcomeLabel } from '@/lib/whatsapp/notification-log-view';

type Action = (formData: FormData) => Promise<void>;
type Ref = { id: string; name: string };

function Submit({ label, pendingLabel = 'Saving…' }: { label: string; pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? pendingLabel : label}
    </button>
  );
}

const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

/* ---------- Tabs + health strip ---------- */

export type WhatsAppTab = { id: string; label: string; count?: number | null; content: ReactNode };
export type HealthItem = { label: string; value: string; sub: string; tab: string; tone?: 'bad' | 'ok' };

/** Section tabs; every panel stays mounted (hidden) so forms keep their input. */
export function WhatsAppTabs({ tabs, initial, health }: { tabs: WhatsAppTab[]; initial: string; health: HealthItem[] }) {
  const [active, setActive] = useState(tabs.some((t) => t.id === initial) ? initial : tabs[0]?.id);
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
      <div className={styles.health}>
        {health.map((item) => (
          <button key={item.label} type="button" className={styles.healthItem} onClick={() => setActive(item.tab)}>
            <span>{item.label}</span>
            <b style={item.tone ? { color: item.tone === 'bad' ? 'var(--p-bad)' : 'var(--p-ok)' } : undefined}>{item.value}</b>
            <small>{item.sub}</small>
          </button>
        ))}
      </div>
      <div className={ui.tabs} role="tablist" aria-label="Sections" style={{ alignSelf: 'flex-start', maxWidth: '100%', overflowX: 'auto' }}>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[tab.id] = el;
            }}
            type="button"
            role="tab"
            id={`wa-tab-${tab.id}`}
            aria-controls={`wa-panel-${tab.id}`}
            aria-selected={active === tab.id}
            tabIndex={active === tab.id ? 0 : -1}
            className={`${ui.tab} ${styles.tabBtn}`}
            onClick={() => setActive(tab.id)}
            onKeyDown={(event) => onKey(event, index)}
          >
            {tab.label}
            {tab.count != null ? <span className={ui.tabCount}>{tab.count}</span> : null}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} id={`wa-panel-${tab.id}`} role="tabpanel" aria-labelledby={`wa-tab-${tab.id}`} hidden={active !== tab.id} className={styles.tabPanel}>
          {tab.content}
        </div>
      ))}
    </>
  );
}

/* ---------- Templates ---------- */

const SAMPLE = {
  affiliate_id: '3f9a2c1b-7e40-4c1a-9b2d-5e6f7a8b9c01',
  affiliate_name: 'Northwind Media',
  campaign_id: 'b12e7f40-6c1a-4d2e-9f3b-1a2b3c4d5e01',
  external_lead_id: 'CI4-L-884213',
  event_id: 'evt_5d2c91',
  payout: '35.00',
  currency: 'EUR',
  timestamp: '2026-11-20 09:50',
};

/** New sold-lead template: same fields as before (name, event_type, body, status) plus an optional change note. */
export function TemplateForm({ action }: { action: Action }) {
  const [name, setName] = useState('');
  const [status, setStatus] = useState('active');
  const [body, setBody] = useState('Lead {external_lead_id} sold for {payout} {currency}.');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const focused = useRef(false);
  const preview = previewNotificationTemplate(body, SAMPLE);

  function insert(macro: string) {
    const token = `{${macro}}`;
    const el = bodyRef.current;
    const start = focused.current ? el?.selectionStart ?? body.length : body.length;
    const end = focused.current ? el?.selectionEnd ?? body.length : body.length;
    setBody(body.slice(0, start) + token + body.slice(end));
    setError(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const fd = new FormData(event.currentTarget);
    const parsed = validateNotificationTemplateWrite({
      name: fd.get('name'),
      event_type: fd.get('event_type'),
      body: fd.get('body'),
      status: fd.get('status'),
      change_note: fd.get('change_note'),
    });
    if (!parsed.ok) {
      event.preventDefault();
      setError(parsed.error);
    }
  }

  return (
    <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.card} aria-labelledby="wa-tpl-new">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="wa-tpl-new">
          New template
        </h2>
        <span className={ui.cardNote}>event: lead.sold</span>
      </div>
      <input type="hidden" name="event_type" value="lead.sold" />
      <div className={ui.grid2}>
        <label className={ui.field} htmlFor="wa-tpl-name">
          <span className={ui.fieldLabel}>
            Name *<span className={ui.fieldHint}>{name.length} / 120</span>
          </span>
          <input id="wa-tpl-name" name="name" required maxLength={120} value={name} onChange={(e) => { setName(e.target.value); setError(null); }} className={ui.input} />
        </label>
        <label className={ui.field} htmlFor="wa-tpl-status">
          Status
          <SearchSelect id="wa-tpl-status" name="status" value={status} onChange={(e) => setStatus(e.target.value)} className={ui.input}>
            {NOTIFICATION_TEMPLATE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {cap(s)}
              </option>
            ))}
          </SearchSelect>
        </label>
      </div>
      <label className={ui.field} htmlFor="wa-tpl-body">
        <span className={ui.fieldLabel}>
          Body *<span className={ui.fieldHint}>{body.length} / 4096</span>
        </span>
        <textarea
          id="wa-tpl-body"
          ref={bodyRef}
          name="body"
          required
          rows={4}
          value={body}
          onFocus={() => {
            focused.current = true;
          }}
          onChange={(e) => {
            setBody(e.target.value);
            setError(null);
          }}
          aria-invalid={preview.ok ? undefined : true}
          className={`${ui.input} ${ui.textarea}`}
        />
        <span className={preview.ok ? ui.fieldHint : ui.fieldError}>
          {preview.ok ? 'Only approved macros; customer PII is never available.' : preview.error}
        </span>
      </label>
      <div className={styles.section}>
        <span className={styles.sectionTitle}>APPROVED MACROS · CLICK TO INSERT</span>
        <span className={styles.chips}>
          {APPROVED_WHATSAPP_MACROS.map((macro) => (
            <button key={macro} type="button" className={styles.macro} onClick={() => insert(macro)}>
              {`{${macro}}`}
            </button>
          ))}
        </span>
      </div>
      <div className={styles.section}>
        <span className={styles.sectionTitle}>PREVIEW · SAMPLE SOLD LEAD</span>
        <div className={styles.bubbleWrap}>
          <div className={styles.bubble}>
            {preview.ok ? preview.value : <span className={styles.bad}>Fix the body to see a preview.</span>}
            <small>09:50 ✓✓</small>
          </div>
        </div>
      </div>
      <label className={ui.field} htmlFor="wa-tpl-note">
        <span className={ui.fieldLabel}>
          Change note <span className={ui.fieldHint}>· optional</span>
        </span>
        <input id="wa-tpl-note" name="change_note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What this version is for" className={ui.input} />
      </label>
      {error ? (
        <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
          <b>Fix before saving:</b>
          <span>{error}</span>
        </p>
      ) : null}
      <div className={ui.formFoot}>
        <Submit label="Create template" />
        <span className={`${ui.note} ${ui.pushRight}`}>Audited as whatsapp.template.upsert</span>
      </div>
    </form>
  );
}

/* ---------- Rules ---------- */

export function RuleForm({ action, templates, campaigns }: { action: Action; templates: Array<{ id: string; name: string; status: string }>; campaigns: Ref[] }) {
  const [name, setName] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [campaignText, setCampaignText] = useState('');
  const [flags, setFlags] = useState({ enabled: true, require_opt_in: true, require_verified: true });
  const [error, setError] = useState<string | null>(null);
  const pickList = campaigns.length > 0;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const fd = new FormData(event.currentTarget);
    const raw = String(fd.get('campaign_ids') ?? '').trim();
    const parsed = validateNotificationRuleWrite({
      name: fd.get('name'),
      event_type: fd.get('event_type'),
      enabled: fd.get('enabled') === 'on',
      template_id: fd.get('template_id'),
      campaign_ids: raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : [],
      require_verified: fd.get('require_verified') === 'on',
      require_opt_in: fd.get('require_opt_in') === 'on',
    });
    if (!parsed.ok) {
      event.preventDefault();
      setError(parsed.error);
    }
  }

  return (
    <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.card} aria-labelledby="wa-rule-new">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="wa-rule-new">
          New rule
        </h2>
        <span className={ui.cardNote}>event: lead.sold</span>
      </div>
      <input type="hidden" name="event_type" value="lead.sold" />
      <div className={ui.grid2}>
        <label className={ui.field} htmlFor="wa-rule-name">
          Name *
          <input id="wa-rule-name" name="name" required maxLength={120} value={name} onChange={(e) => { setName(e.target.value); setError(null); }} className={ui.input} />
        </label>
        <label className={ui.field} htmlFor="wa-rule-tpl">
          Template *
          <SearchSelect id="wa-rule-tpl" name="template_id" required value={templateId} onChange={(e) => { setTemplateId(e.target.value); setError(null); }} className={ui.input}>
            <option value="" disabled>
              Select template
            </option>
            {templates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name} ({tpl.status})
              </option>
            ))}
          </SearchSelect>
        </label>
      </div>
      {pickList ? (
        <fieldset className={styles.section} style={{ border: 0, margin: 0, padding: 0 }}>
          <legend className={styles.sectionTitle} style={{ padding: 0, marginBottom: 8 }}>
            CAMPAIGNS · NONE SELECTED = ALL CAMPAIGNS
          </legend>
          <input
            type="hidden"
            name="campaign_ids"
            value={[...picked, ...campaignText.split(',').map((id) => id.trim()).filter(Boolean)].join(',')}
          />
          <div className={styles.toggles}>
            {campaigns.map((c) => {
              const on = picked.includes(c.id);
              return (
                <button key={c.id} type="button" className={styles.toggle} aria-pressed={on} onClick={() => setPicked(on ? picked.filter((id) => id !== c.id) : [...picked, c.id])}>
                  <span aria-hidden="true">{on ? '✓' : '+'}</span>
                  {c.name}
                </button>
              );
            })}
          </div>
          <label className={ui.field} htmlFor="wa-rule-extra">
            <span className={ui.fieldLabel}>
              Other campaign IDs <span className={ui.fieldHint}>· optional, comma-separated, for campaigns not listed</span>
            </span>
            <input id="wa-rule-extra" value={campaignText} onChange={(e) => setCampaignText(e.target.value)} className={`${ui.input} ${ui.inputMono}`} />
          </label>
        </fieldset>
      ) : (
        <label className={ui.field} htmlFor="wa-rule-campaigns">
          <span className={ui.fieldLabel}>
            Campaign IDs <span className={ui.fieldHint}>· optional, comma-separated; empty = all</span>
          </span>
          <input id="wa-rule-campaigns" name="campaign_ids" value={campaignText} onChange={(e) => setCampaignText(e.target.value)} className={`${ui.input} ${ui.inputMono}`} />
        </label>
      )}
      {(
        [
          ['enabled', 'Enabled', 'Disabled rules are ignored by the worker.'],
          ['require_opt_in', 'Require opt-in', 'The affiliate must have WhatsApp switched on.'],
          ['require_verified', 'Require verified number', 'The affiliate’s number must be verified.'],
        ] as const
      ).map(([key, label, hint]) => (
        <label key={key} className={styles.check}>
          <input type="checkbox" name={key} checked={flags[key]} onChange={(e) => setFlags({ ...flags, [key]: e.target.checked })} />
          {label}
          <small>{hint}</small>
        </label>
      ))}
      {error ? (
        <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
          <b>Fix before saving:</b>
          <span>{error}</span>
        </p>
      ) : null}
      <div className={ui.formFoot}>
        <Submit label="Create rule" />
      </div>
    </form>
  );
}

/* ---------- Affiliates ---------- */

export type PrefRow = {
  affiliate_id: string;
  name: string;
  enabled: boolean;
  verification: string;
  suspended: boolean;
  reason: string | null;
  number: string | null;
  effective: boolean;
  why: string | null;
};

/** Preference table + admin override form (affiliate_id, verification_status, admin_suspended, reason) as before. */
export function AffiliateOverrides({ action, prefs, affiliates }: { action: Action; prefs: PrefRow[]; affiliates: Ref[] }) {
  const [affiliateId, setAffiliateId] = useState('');
  const [other, setOther] = useState(false);
  const [verification, setVerification] = useState('verified');
  const [suspended, setSuspended] = useState(false);
  const [reason, setReason] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const options = [...affiliates, ...prefs.filter((p) => !affiliates.some((a) => a.id === p.affiliate_id)).map((p) => ({ id: p.affiliate_id, name: p.name }))];

  function pick(row: PrefRow) {
    setOther(!options.some((o) => o.id === row.affiliate_id));
    setAffiliateId(row.affiliate_id);
    setVerification(row.verification);
    setSuspended(row.suspended);
    setReason(row.reason ?? '');
    formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  return (
    <div className={ui.split}>
      <section className={ui.card} aria-labelledby="wa-prefs">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="wa-prefs">
            Affiliate WhatsApp preferences
          </h2>
        </div>
        {prefs.length === 0 ? (
          <div className={ui.emptySm}>
            <b>No preference rows loaded</b>
            <p>Affiliate self-service prefs come from M05; admin overrides are stored here.</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className={ui.table} style={{ minWidth: 560 }}>
              <caption className="afx-visually-hidden">Affiliate WhatsApp preferences</caption>
              <thead>
                <tr>
                  <th scope="col">Affiliate</th>
                  <th scope="col">Enabled</th>
                  <th scope="col">Verified</th>
                  <th scope="col">Suspended</th>
                  <th scope="col">Number</th>
                  <th scope="col">Effective</th>
                </tr>
              </thead>
              <tbody>
                {prefs.map((row) => (
                  <tr key={row.affiliate_id} className={row.affiliate_id === affiliateId ? ui.rowActive : undefined}>
                    <td>
                      <button type="button" className={ui.rowButton} onClick={() => pick(row)} aria-label={`Override ${row.name}`}>
                        <b className={ui.ellipsis}>{row.name}</b>
                      </button>
                    </td>
                    <td>{row.enabled ? 'yes' : 'no'}</td>
                    <td>{cap(row.verification)}</td>
                    <td>{row.suspended ? <span className={styles.bad}>yes</span> : 'no'}</td>
                    <td className={ui.mono}>{row.number ?? '—'}</td>
                    <td>
                      <span className={styles.cellStack}>
                        <b style={{ color: row.effective ? 'var(--p-ok)' : 'var(--p-mute)' }}>{row.effective ? 'Receives' : 'Off'}</b>
                        {row.why ? <span className={`${ui.sub} ${ui.mono}`}>{row.why}</span> : null}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={ui.note}>Affiliates set opt-in, number and events themselves. Admins set verification and suspension here.</p>
      </section>

      <form ref={formRef} action={action} onReset={keepControlledValues} className={ui.card} aria-labelledby="wa-ov">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="wa-ov">
            Admin override
          </h2>
        </div>
        <label className={ui.field} htmlFor="wa-ov-aff">
          Affiliate *
          {options.length ? (
            <SearchSelect
              id="wa-ov-aff"
              name={other ? undefined : 'affiliate_id'}
              required
              value={other ? '__other' : affiliateId}
              onChange={(e) => {
                const isOther = e.target.value === '__other';
                setOther(isOther);
                setAffiliateId(isOther ? '' : e.target.value);
              }}
              className={ui.input}
            >
              <option value="" disabled>
                Select affiliate
              </option>
              {options.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
              <option value="__other">Other affiliate (enter ID)…</option>
            </SearchSelect>
          ) : null}
          {!options.length || other ? (
            <input
              id={options.length ? 'wa-ov-aff-id' : 'wa-ov-aff'}
              name="affiliate_id"
              required
              aria-label={options.length ? 'Affiliate ID' : undefined}
              value={affiliateId}
              onChange={(e) => setAffiliateId(e.target.value)}
              placeholder="Affiliate ID (UUID)"
              className={`${ui.input} ${ui.inputMono}`}
            />
          ) : null}
        </label>
        <label className={ui.field} htmlFor="wa-ov-ver">
          Verification status
          <SearchSelect id="wa-ov-ver" name="verification_status" value={verification} onChange={(e) => setVerification(e.target.value)} className={ui.input}>
            <option value="unverified">Unverified</option>
            <option value="pending">Pending</option>
            <option value="verified">Verified</option>
          </SearchSelect>
        </label>
        <label className={styles.check}>
          <input type="checkbox" name="admin_suspended" checked={suspended} onChange={(e) => setSuspended(e.target.checked)} />
          Admin suspended
          <small>Suspension always wins over the affiliate’s own settings.</small>
        </label>
        <label className={ui.field} htmlFor="wa-ov-reason">
          <span className={ui.fieldLabel}>
            Suspension reason <span className={styles.adminOnly}>ADMIN ONLY</span>
          </span>
          <input id="wa-ov-reason" name="admin_suspension_reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Never shown to the affiliate" className={ui.input} />
        </label>
        <div className={ui.formFoot}>
          <Submit label="Save affiliate override" />
          {affiliateId && !other ? (
            <Link href={`/affiliates/${affiliateId}`} className={ui.btn}>
              Open affiliate
            </Link>
          ) : null}
        </div>
      </form>
    </div>
  );
}

/* ---------- Queue ---------- */

export type QueueRow = {
  id: string;
  external_lead_id: string;
  affiliateName: string;
  status: string;
  delivery: string;
  attempts: string;
  next: string | null;
  providerMessageId: string | null;
  error: string | null;
};

export function QueueTable({ rows, statuses }: { rows: QueueRow[]; statuses: readonly string[] }) {
  const [filter, setFilter] = useState('');
  const shown = filter ? rows.filter((r) => r.status === filter) : rows;
  return (
    <section className={ui.card} aria-labelledby="wa-queue">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="wa-queue">
          Queue
        </h2>
        <Link href="/notification-logs" className={`${ui.cardLink} ${ui.pushRight}`}>
          Notification logs →
        </Link>
      </div>
      <div className={ui.tabs} role="group" aria-label="Queue status" style={{ alignSelf: 'flex-start', maxWidth: '100%', overflowX: 'auto' }}>
        {['', ...statuses].map((s) => (
          <button key={s || 'all'} type="button" className={`${ui.tab} ${styles.tabBtn}`} aria-pressed={filter === s} aria-current={filter === s ? 'page' : undefined} onClick={() => setFilter(s)}>
            {s ? outcomeLabel(s) : 'All'}
            <span className={ui.tabCount}>{s ? rows.filter((r) => r.status === s).length : rows.length}</span>
          </button>
        ))}
      </div>
      <p className={ui.note}>Sold events enqueue once. Worker retries with backoff; provider outages never block CI4 ingest.</p>
      {rows.length === 0 ? (
        <div className={ui.emptySm}>
          <b>Queue empty</b>
          <p>Sold lead events appear here once.</p>
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className={ui.table} style={{ minWidth: 720 }}>
            <caption className="afx-visually-hidden">Notification queue</caption>
            <thead>
              <tr>
                <th scope="col">External lead</th>
                <th scope="col">Affiliate</th>
                <th scope="col">Status</th>
                <th scope="col">Delivery</th>
                <th scope="col">Attempts</th>
                <th scope="col">Next attempt</th>
                <th scope="col">Provider msg</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.id}>
                  <td>
                    <span className={styles.cellStack}>
                      <b className={ui.mono}>{row.external_lead_id}</b>
                      {row.error ? <span className={`${ui.sub} ${ui.ellipsis}`} title={row.error}>{row.error}</span> : null}
                    </span>
                  </td>
                  <td>
                    <span className={ui.ellipsis}>{row.affiliateName}</span>
                  </td>
                  <td>
                    <span className={`${ui.pill} ${ui[OUTCOME_TONE[row.status] ?? 'tone-archived']}`}>{outcomeLabel(row.status)}</span>
                  </td>
                  <td>
                    <span className={`${ui.pill} ${ui[OUTCOME_TONE[row.delivery] ?? 'tone-archived']}`}>{outcomeLabel(row.delivery)}</span>
                  </td>
                  <td className={ui.mono}>{row.attempts}</td>
                  <td className={ui.sub}>{row.next ?? '—'}</td>
                  <td className={`${ui.mono} ${ui.sub}`}>
                    <span className={ui.ellipsis}>{row.providerMessageId ?? '—'}</span>
                  </td>
                  <td>
                    <DeleteRecordButton resource="message-queue" id={row.id} name={row.external_lead_id} kind="queued message" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
