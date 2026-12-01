'use client';
import { SearchSelect } from '@affluxa/ui';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import {
  APPROVED_ROTATOR_MACROS,
  LANDING_HEALTH_STATUSES,
  LANDING_PAGE_STATUSES,
  validateLandingPageWrite,
  type CampaignRecord,
  type LandingPageRecord,
} from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/landing-pages/landing-pages.module.css';
import { landingPagePayloadFromForm } from '@/lib/landing-pages/landing-page-payload';
import { LandingQuickActions } from './landing-quick-actions';
import { HEALTH_TONE, assignabilityChecks, breakdownUrl, parseLabelsPreview } from '@/lib/landing-pages/landing-page-view';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';

type Values = {
  campaign_id: string;
  label: string;
  destination_url: string;
  status: string;
  labels: string;
  health_status: string;
  health_checked_at: string;
  health_notes: string;
  external_landing_page_id: string;
};

function initialValues(page?: LandingPageRecord): Values {
  return {
    campaign_id: page?.campaign_id ?? '',
    label: page?.label ?? '',
    destination_url: page?.destination_url ?? '',
    status: page?.status ?? 'draft',
    labels: (page?.labels ?? []).join(', '),
    health_status: page?.health_status ?? 'unknown',
    health_checked_at: page?.health_checked_at ?? '',
    health_notes: page?.health_notes ?? '',
    external_landing_page_id: page?.external_landing_page_id ?? '',
  };
}

const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

const STATUS_HINT: Record<string, string> = {
  draft: 'Not assignable until approved',
  approved: 'Rotators can send traffic here',
  disabled: 'Kept for history; not assignable',
  unhealthy: 'Usually set by the health monitor',
};

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Saving…' : label}
    </button>
  );
}

function LeaveGuard({ enabled }: { enabled: boolean }) {
  const { pending } = useFormStatus();
  useEffect(() => {
    if (!enabled || pending) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [enabled, pending]);
  return null;
}

/**
 * Landing page create/edit form. Posts the same fields as before to
 * createLandingPageAction / updateLandingPageAction; before submitting it runs the
 * shared validateLandingPageWrite on the same payload the action builds.
 */
export function LandingPageForm({
  action,
  landingPage,
  campaigns,
  submitLabel,
  cancelHref,
  footerNote,
  sidebar,
  belowForm,
  quickAction,
}: {
  action: (formData: FormData) => Promise<void>;
  landingPage?: LandingPageRecord;
  campaigns: Pick<CampaignRecord, 'id' | 'name' | 'status'>[];
  submitLabel: string;
  /** Create form: a Cancel link instead of Discard. */
  cancelHref?: string;
  footerNote?: ReactNode;
  /** Extra cards under the live Assignability card (detail page). */
  sidebar?: ReactNode;
  /** Extra cards under the form in the left column (detail page activity). */
  belowForm?: ReactNode;
  /** Detail page: Approve / Disable shortcuts (blocked while there are unsaved edits). */
  quickAction?: (formData: FormData) => Promise<void>;
}) {
  const [saved] = useState(() => initialValues(landingPage));
  const [values, setValues] = useState(saved);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  // Until the URL field has been focused, browsers may report selectionStart 0; append instead.
  const urlFocused = useRef(false);
  const editing = Boolean(landingPage);
  const dirty = (Object.keys(saved) as Array<keyof Values>).some((key) => saved[key] !== values[key]);

  const set = (key: keyof Values) => (event: { target: { value: string } }) => {
    const value = event.target.value;
    setValues((current) => ({ ...current, [key]: value }));
    setSubmitError(null);
  };

  const url = values.destination_url.trim() ? breakdownUrl(values.destination_url) : null;
  const labels = parseLabelsPreview(values.labels);
  const campaign = campaigns.find((c) => c.id === values.campaign_id) ?? null;
  const checks = assignabilityChecks(values);
  const assignable = checks.every((check) => check.ok);
  const approveDownConflict = values.status === 'approved' && values.health_status === 'down';

  async function insertMacro(name: string) {
    const token = `{${name}}`;
    try {
      await navigator.clipboard.writeText(token);
    } catch {
      // Clipboard may be blocked; still insert.
    }
    const input = urlRef.current;
    const current = values.destination_url;
    const start = urlFocused.current ? input?.selectionStart ?? current.length : current.length;
    const end = urlFocused.current ? input?.selectionEnd ?? current.length : current.length;
    const next = current.slice(0, start) + token + current.slice(end);
    setValues((v) => ({ ...v, destination_url: next }));
    setCopied(token);
    window.setTimeout(() => setCopied((value) => (value === token ? null : value)), 1500);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const parsed = validateLandingPageWrite(landingPagePayloadFromForm(new FormData(event.currentTarget)));
    if (!parsed.ok) {
      event.preventDefault();
      setSubmitError(parsed.error);
    }
  }

  return (
    <div className={ui.split}>
      <div className={ui.col}>
      <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.col}>
        <LeaveGuard enabled={editing && dirty} />
        {landingPage ? <input type="hidden" name="id" value={landingPage.id} /> : null}

        <section className={ui.card} aria-labelledby="lp-dest">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="lp-dest">
              Destination
            </h2>
            {editing && dirty ? <span className={ui.dirty}>Unsaved changes</span> : <span className={ui.cardNote}>* required</span>}
          </div>
          <div className={ui.grid2}>
            <label className={ui.field} htmlFor="lp-campaign">
              Campaign *
              <SearchSelect id="lp-campaign" name="campaign_id" required value={values.campaign_id} onChange={set('campaign_id')} className={ui.input}>
                <option value="" disabled>
                  Select campaign
                </option>
                {landingPage && !campaigns.some((c) => c.id === landingPage.campaign_id) ? (
                  <option value={landingPage.campaign_id}>Current campaign ({landingPage.campaign_id.slice(0, 8)}…)</option>
                ) : null}
                {campaigns.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name} ({option.status})
                  </option>
                ))}
              </SearchSelect>
              {campaign && campaign.status !== 'active' ? (
                <span className={ui.fieldHint}>Campaign is {campaign.status} — no traffic until it is active.</span>
              ) : null}
            </label>
            <label className={ui.field} htmlFor="lp-label">
              Label *
              <input id="lp-label" name="label" required maxLength={200} value={values.label} onChange={set('label')} placeholder="e.g. Solar NL · Quiz" className={ui.input} />
            </label>
            <label className={`${ui.field} ${ui.span2}`} htmlFor="lp-url">
              <span className={ui.fieldLabel}>
                Destination URL (https only) *<span className={ui.fieldHint}>{values.destination_url.length} / 2048</span>
              </span>
              <input
                id="lp-url"
                ref={urlRef}
                name="destination_url"
                required
                spellCheck={false}
                value={values.destination_url}
                onChange={set('destination_url')}
                onFocus={() => {
                  urlFocused.current = true;
                }}
                placeholder="https://offers.example.com/path?aff={affiliate_id}&clk={click_id}"
                aria-invalid={url && !url.ok ? true : undefined}
                aria-describedby="lp-url-check"
                className={`${ui.input} ${ui.inputMono}`}
              />
              <span id="lp-url-check" className={url && !url.ok ? ui.fieldError : ui.fieldHint}>
                {url && !url.ok ? url.error : 'Public https host · no credentials'}
              </span>
            </label>
          </div>
          <div className={styles.macros}>
            <span className={ui.fieldLabel}>
              <b>Destination macros</b>
              <span className={url?.ok && url.unknownMacros.length ? ui.fieldError : ui.fieldHint} aria-live="polite">
                {copied
                  ? `Copied ${copied}`
                  : url?.ok && url.unknownMacros.length
                    ? `Unknown: ${url.unknownMacros.map((m) => `{${m}}`).join(', ')} — use an approved macro`
                    : 'Click to copy and insert at the cursor'}
              </span>
            </span>
            <span className={ui.chips}>
              {APPROVED_ROTATOR_MACROS.map((name) => (
                <button key={name} type="button" className={`${ui.chip} ${ui.chipAcc}`} onClick={() => insertMacro(name)}>
                  {`{${name}}`}
                </button>
              ))}
            </span>
          </div>
          {url?.ok ? (
            <div className={styles.urlBox}>
              <dl className={ui.kv}>
                <dt>Host</dt>
                <dd>
                  <b>{url.host}</b> <span className={ui.sub}>· https</span>
                </dd>
                <dt>Path</dt>
                <dd className={ui.mono}>{url.path}</dd>
                <dt>Params</dt>
                <dd>
                  {url.params.length ? (
                    <span className={styles.params}>
                      {url.params.map((param, index) => (
                        <span key={`${param.key}-${index}`} className={ui.mono}>
                          <b>{param.key}</b> = <span className={param.known ? undefined : ui.fieldError}>{param.value}</span>
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className={ui.sub}>None — no click or affiliate id is passed.</span>
                  )}
                </dd>
              </dl>
              <div>
                <span className={ui.eyebrow}>Resolved for a sample click</span>
                <p className={styles.resolved}>{url.resolved}</p>
              </div>
            </div>
          ) : null}
        </section>

        <section className={ui.card} aria-labelledby="lp-status">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="lp-status">
              Status &amp; labels
            </h2>
            <span className={ui.cardNote}>Approved + not down = assignable</span>
          </div>
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Status</legend>
            <div className={styles.segmented}>
              {LANDING_PAGE_STATUSES.map((status) => (
                <label key={status}>
                  <input type="radio" name="status" value={status} checked={values.status === status} onChange={set('status')} />
                  {cap(status)}
                </label>
              ))}
            </div>
            <span className={approveDownConflict ? ui.fieldError : ui.fieldHint}>
              {approveDownConflict ? 'cannot approve a landing page marked health_status=down.' : STATUS_HINT[values.status]}
            </span>
          </fieldset>
          <div className={ui.grid2}>
            <label className={ui.field} htmlFor="lp-ext">
              External landing page ID
              <input
                id="lp-ext"
                name="external_landing_page_id"
                value={values.external_landing_page_id}
                onChange={set('external_landing_page_id')}
                placeholder="CI4-LP-…"
                className={`${ui.input} ${ui.inputMono}`}
              />
              <span className={ui.fieldHint}>Maps CI4 lead events to this page</span>
            </label>
            <label className={ui.field} htmlFor="lp-labels">
              Labels (comma-separated)
              <input id="lp-labels" name="labels" value={values.labels} onChange={set('labels')} placeholder="quiz, mobile, nl" className={ui.input} />
              <span className={styles.chipRow}>
                {labels.map((label) => (
                  <span key={label} className={`${ui.chip} ${label.length > 40 ? ui.chipBad : ''}`}>
                    {label}
                  </span>
                ))}
                <span className={ui.fieldHint}>{labels.length ? `${labels.length} / 20 · max 40 chars each` : 'Optional tags'}</span>
              </span>
            </label>
          </div>
        </section>

        <section className={ui.card} aria-labelledby="lp-health">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="lp-health">
              Health
            </h2>
            <span className={ui.cardNote}>Set by monitoring or by hand</span>
          </div>
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Health status</legend>
            <div className={styles.segmented}>
              {LANDING_HEALTH_STATUSES.map((status) => (
                <label key={status}>
                  <input type="radio" name="health_status" value={status} checked={values.health_status === status} onChange={set('health_status')} />
                  <span className={`${styles.dot} ${ui[HEALTH_TONE[status] ?? 'tone-archived']}`} aria-hidden="true" />
                  {cap(status)}
                </label>
              ))}
            </div>
          </fieldset>
          <div className={ui.grid2}>
            <label className={ui.field} htmlFor="lp-checked">
              Health checked at (ISO optional)
              <input
                id="lp-checked"
                name="health_checked_at"
                value={values.health_checked_at}
                onChange={set('health_checked_at')}
                placeholder="2026-11-20T09:30:00Z"
                className={`${ui.input} ${ui.inputMono}`}
              />
            </label>
            <label className={`${ui.field} ${ui.span2}`} htmlFor="lp-notes">
              <span className={ui.fieldLabel}>
                Health notes<span className={ui.fieldHint}>{values.health_notes.replace(/\r?\n/g, '\r\n').length} / 2000</span>
              </span>
              <textarea
                id="lp-notes"
                name="health_notes"
                rows={3}
                value={values.health_notes}
                onChange={set('health_notes')}
                placeholder="What was checked, what failed, who to contact…"
                className={`${ui.input} ${ui.textarea}`}
              />
            </label>
          </div>
          {submitError ? (
            <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
              <b>Fix before saving:</b>
              <span>{submitError}</span>
            </p>
          ) : null}
          <div className={ui.formFoot}>
            <SubmitButton label={submitLabel} />
            {cancelHref ? (
              <Link href={cancelHref} className={ui.btn}>
                Cancel
              </Link>
            ) : (
              <button
                type="button"
                className={ui.btn}
                disabled={!dirty}
                onClick={() => {
                  setValues(saved);
                  setSubmitError(null);
                }}
              >
                Discard
              </button>
            )}
            {footerNote ? <span className={`${ui.note} ${ui.pushRight}`}>{footerNote}</span> : null}
          </div>
        </section>
      </form>
      {belowForm}
      </div>

      <div className={ui.col}>
        <section className={ui.card} aria-labelledby="lp-assign">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="lp-assign">
              Assignability
            </h2>
            <span className={`${ui.pill} ${ui[assignable ? 'tone-active' : 'tone-archived']}`}>{assignable ? 'Assignable' : 'Not assignable'}</span>
          </div>
          <ul className={styles.checks}>
            {checks.map((check) => (
              <li key={check.text} className={check.ok ? styles.checkOk : styles.checkWarn}>
                <b aria-hidden="true">{check.ok ? '✓' : '!'}</b>
                <span>{check.text}</span>
              </li>
            ))}
          </ul>
          {editing ? (
            dirty ? <p className={ui.note}>Reflects your unsaved edits.</p> : null
          ) : (
            <p className={styles.softBox}>
              New pages usually start as <b>draft</b>. Approve once the URL is checked — only then can rotators send traffic to it.
            </p>
          )}
        </section>
        {landingPage && quickAction ? (
          <section className={ui.card} aria-labelledby="lp-quick">
            <h2 className={ui.cardTitle} id="lp-quick">
              Quick actions
            </h2>
            <LandingQuickActions action={quickAction} page={landingPage} blocked={dirty} />
            <p className={ui.note}>
              {dirty
                ? 'Save or discard your edits first — quick actions post the saved details.'
                : 'Quick actions save immediately with the saved details. Disabling removes the page from rotator assignment.'}
            </p>
          </section>
        ) : null}
        {sidebar}
      </div>
    </div>
  );
}
