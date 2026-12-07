'use client';
import { SearchSelect } from '@affluxa/ui';

import Link from 'next/link';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { POSTBACK_MACROS, renderPostbackUrl, validatePostbackConfigWrite } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/portal/postbacks/portal-postbacks.module.css';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';
import { templateParts, urlChecks } from '@/lib/postbacks/postback-view';
import {
  MACRO_HELP,
  PORTAL_EVENTS,
  PORTAL_STATUSES,
  orderedEvents,
  orderedStatuses,
  portalPostbackPayload,
  portalSampleContext,
} from '@/lib/affiliate-portal/postbacks-view';

export type PortalPostbackFormValues = {
  id: string | null;
  name: string;
  campaign_id: string | null;
  url_template: string;
  fire_on: string[];
  fire_on_status: string[];
  http_method: 'GET' | 'POST';
  status: 'active' | 'disabled';
  secret_header_name: string | null;
  has_secret: boolean;
};

function SaveButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Saving…' : label}
    </button>
  );
}

/**
 * Configure screen body: add / edit one of the affiliate's own postback endpoints. Posts the API routes' fields
 * (fire_on comma-separated) — never affiliate_id. `affiliateId` is only used for the
 * client-side check with the server's validator and the preview.
 */
export function PortalPostbackForm({
  action,
  initial,
  campaigns,
  affiliateId,
  serverError,
  aside,
}: {
  action: (formData: FormData) => Promise<void>;
  initial: PortalPostbackFormValues;
  /** Campaigns the affiliate is actively assigned to. */
  campaigns: Array<{ id: string; name: string }>;
  affiliateId: string;
  serverError?: string | null;
  /** Server-rendered extra card under the preview (recent attempts while editing). */
  aside?: ReactNode;
}) {
  const editing = Boolean(initial.id);
  const [name, setName] = useState(initial.name);
  const [campaignId, setCampaignId] = useState(initial.campaign_id ?? '');
  const [template, setTemplate] = useState(initial.url_template);
  const [fireOn, setFireOn] = useState<string[]>(initial.fire_on);
  const [fireOnStatus, setFireOnStatus] = useState<string[]>(initial.fire_on_status);
  const [method, setMethod] = useState<string>(initial.http_method);
  const [status, setStatus] = useState<string>(initial.status);
  const [secretHeader, setSecretHeader] = useState(initial.secret_header_name ?? '');
  const [secretValue, setSecretValue] = useState('');
  // Client check result. A server error arrives as a prop after the redirect back (the form
  // may keep its state across that redirect, so it can't be an initial state value).
  const [clientError, setError] = useState<string | null>(null);
  const error = clientError ?? serverError ?? null;
  const urlRef = useRef<HTMLTextAreaElement>(null);
  const urlFocused = useRef(false);

  const assigned = campaigns.some((campaign) => campaign.id === campaignId);
  const checks = template.trim() ? urlChecks(template) : null;
  const preview =
    checks?.valid ? renderPostbackUrl(template.trim(), portalSampleContext(affiliateId, campaignId || null)) : null;
  const clear = () => setError(null);

  function insertMacro(macro: string) {
    const input = urlRef.current;
    const start = urlFocused.current ? input?.selectionStart ?? template.length : template.length;
    const end = urlFocused.current ? input?.selectionEnd ?? template.length : template.length;
    setTemplate(template.slice(0, start) + macro + template.slice(end));
    clear();
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + macro.length, start + macro.length);
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const payload = portalPostbackPayload(new FormData(event.currentTarget));
    const parsed = validatePostbackConfigWrite({ ...payload, affiliate_id: affiliateId });
    if (!parsed.ok) {
      event.preventDefault();
      setError(parsed.error);
    }
  }

  return (
    <form
      action={action}
      onSubmit={onSubmit}
      onReset={keepControlledValues}
      className={styles.configure}
      aria-labelledby="ppb-form-title"
    >
      <section className={`${ui.card} ${styles.formCard}`}>
        <div className={ui.cardHead}>
          <h2 className={styles.formTitle} id="ppb-form-title">
            Endpoint
          </h2>
          <span className={ui.cardNote}>* required</span>
        </div>
        {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}

        <div className={ui.grid2}>
          <label className={ui.field} htmlFor="ppb-name">
            <span className={ui.fieldLabel}>
              Name *<span className={ui.fieldHint}>{name.length} / 200</span>
            </span>
            <input
              id="ppb-name"
              name="name"
              required
              maxLength={200}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clear();
              }}
              placeholder="My tracker · Sold"
              className={ui.input}
            />
          </label>

          <label className={ui.field} htmlFor="ppb-campaign">
            Campaign
            <SearchSelect
              id="ppb-campaign"
              name="campaign_id"
              value={campaignId}
              onChange={(e) => {
                setCampaignId(e.target.value);
                clear();
              }}
              aria-describedby="ppb-campaign-hint"
              className={ui.input}
            >
              <option value="">All my campaigns</option>
              {campaigns.map((campaign) => (
                <option key={campaign.id} value={campaign.id}>
                  {campaign.name}
                </option>
              ))}
              {campaignId && !assigned ? (
                <option value={campaignId}>Campaign {campaignId.slice(0, 8)}… (not in your active campaigns)</option>
              ) : null}
            </SearchSelect>
            <span id="ppb-campaign-hint" className={campaignId && !assigned ? ui.fieldError : ui.fieldHint}>
              {campaignId && !assigned
                ? 'This campaign isn’t one of your active campaigns — saving may be refused.'
                : 'Only campaigns you’re actively assigned to'}
            </span>
          </label>

          <label className={`${ui.field} ${ui.span2}`} htmlFor="ppb-url">
            <span className={ui.fieldLabel}>
              Endpoint URL (https) *<span className={ui.fieldHint}>{template.length} / 2048</span>
            </span>
            <textarea
              id="ppb-url"
              ref={urlRef}
              name="url_template"
              required
              rows={3}
              spellCheck={false}
              value={template}
              onFocus={() => {
                urlFocused.current = true;
              }}
              onChange={(e) => {
                setTemplate(e.target.value.replace(/[\r\n]+/g, ''));
                clear();
              }}
              placeholder="https://your-tracker.com/postback?click={click_id}&payout={payout}"
              aria-invalid={checks && !checks.valid ? true : undefined}
              aria-describedby="ppb-url-hint"
              className={`${ui.input} ${ui.textarea} ${ui.inputMono}`}
            />
            <span
              id="ppb-url-hint"
              className={checks && !checks.valid ? ui.fieldError : checks?.unknownMacros.length ? styles.fieldWarn : ui.fieldHint}
            >
              {checks && !checks.valid
                ? checks.error
                : checks?.unknownMacros.length
                  ? `${checks.unknownMacros.join(', ')} isn’t a known macro — it would be sent as-is`
                  : 'Macros are filled in per event; the host must be fixed.'}
            </span>
          </label>
        </div>

        <div className={styles.fieldset}>
          <span className={styles.legend}>Macros · click to add</span>
          <span className={styles.macroChips}>
            {POSTBACK_MACROS.map((macro) => (
              <button
                key={macro}
                type="button"
                className={styles.macroChip}
                aria-pressed={template.includes(macro)}
                title={MACRO_HELP[macro]}
                onClick={() => insertMacro(macro)}
              >
                {macro}
              </button>
            ))}
          </span>
        </div>

        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Fire on *</legend>
          <input type="hidden" name="fire_on" value={orderedEvents(fireOn).join(',')} />
          <div className={styles.toggles}>
            {PORTAL_EVENTS.map(({ event, label, detail }) => {
              const on = fireOn.includes(event);
              return (
                <button
                  key={event}
                  type="button"
                  className={styles.toggle}
                  aria-pressed={on}
                  onClick={() => {
                    setFireOn((current) => (on ? current.filter((e) => e !== event) : [...current, event]));
                    clear();
                  }}
                >
                  <b>
                    <span aria-hidden="true">{on ? '✓' : '+'}</span> {label}
                  </b>
                  <span className={styles.toggleHint}>{detail}</span>
                </button>
              );
            })}
          </div>
          {fireOn.length === 0 ? <span className={ui.fieldError}>Choose at least one event.</span> : null}
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Lead status</legend>
          <input type="hidden" name="fire_on_status" value={orderedStatuses(fireOnStatus).join(',')} />
          <div className={styles.toggles}>
            {PORTAL_STATUSES.map(({ status, label }) => {
              const on = fireOnStatus.includes(status);
              return (
                <button
                  key={status}
                  type="button"
                  className={styles.toggle}
                  aria-pressed={on}
                  onClick={() => {
                    setFireOnStatus((current) => (on ? current.filter((item) => item !== status) : [...current, status]));
                    clear();
                  }}
                >
                  <b>
                    <span aria-hidden="true">{on ? '✓' : '+'}</span> {label}
                  </b>
                </button>
              );
            })}
          </div>
          <span className={ui.fieldHint}>Leave empty to fire for every status of the selected events.</span>
        </fieldset>

        <div className={styles.optionsRow}>
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Method</legend>
            <div className={styles.segmented}>
              {['GET', 'POST'].map((value) => (
                <label key={value}>
                  <input type="radio" name="http_method" value={value} checked={method === value} onChange={() => setMethod(value)} />
                  {value}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Status</legend>
            <div className={styles.segmented}>
              {[
                ['active', 'Active'],
                ['disabled', 'Paused'],
              ].map(([value, label]) => (
                <label key={value}>
                  <input type="radio" name="status" value={value} checked={status === value} onChange={() => setStatus(value)} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className={ui.field} htmlFor="ppb-secret-header">
            <span className={ui.fieldLabel}>
              <span>
                Secret header name <span className={ui.fieldHint}>· optional</span>
              </span>
            </span>
            <input
              id="ppb-secret-header"
              name="secret_header_name"
              maxLength={100}
              value={secretHeader}
              onChange={(e) => {
                setSecretHeader(e.target.value);
                clear();
              }}
              placeholder="X-Signature"
              className={`${ui.input} ${ui.inputMono}`}
            />
          </label>
          <label className={ui.field} htmlFor="ppb-secret-value">
            Secret value
            <input
              id="ppb-secret-value"
              name="secret_value"
              type="password"
              maxLength={500}
              autoComplete="new-password"
              value={secretValue}
              onChange={(e) => setSecretValue(e.target.value)}
              placeholder={initial.has_secret ? 'Secret set · leave blank to keep' : ''}
              className={ui.input}
            />
            <span className={ui.fieldHint}>We store it and never show it again</span>
          </label>
        </div>

        {error ? (
          <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Couldn’t save.</b>
            <span>{error}</span>
          </p>
        ) : null}
        <div className={`${ui.formFoot} ${styles.formFoot}`}>
          <SaveButton label={editing ? 'Save changes' : 'Add endpoint'} />
          <Link href="/portal/postbacks" className={ui.btn}>
            Cancel
          </Link>
          {editing ? <span className={`${ui.note} ${ui.pushRight}`}>Changes apply to new events</span> : null}
        </div>
      </section>

      <div className={ui.col}>
        <section className={ui.card} aria-labelledby="ppb-safety">
          <h2 className={ui.cardTitle} id="ppb-safety">
            URL safety
          </h2>
          {checks ? (
            <ul className={styles.checks}>
              {checks.checks.map((check) => (
                <li key={check.text} className={check.ok ? styles.checkOk : styles.checkBad}>
                  <b aria-hidden="true">{check.ok ? '✓' : '✕'}</b>
                  <span>{check.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={ui.note}>Enter an endpoint URL to check it.</p>
          )}
        </section>
        <section className={ui.card} aria-labelledby="ppb-preview">
          <h2 className={ui.cardTitle} id="ppb-preview">
            Example · a sold lead from your click
          </h2>
          {preview ? (
            <>
              <p className={`${styles.preview} ${styles.previewAcc}`}>
                <span className={styles.method}>{method}</span>
                {preview}
              </p>
              <p className={styles.template}>
                {templateParts(template.trim()).map((part, index) => (
                  <span key={index} className={part.macro ? (part.known ? styles.macro : styles.macroBad) : undefined}>
                    {part.text}
                  </span>
                ))}
              </p>
              {secretHeader.trim() ? <span className={`${ui.mono} ${ui.muted}`}>{secretHeader.trim()}: ••••••</span> : null}
            </>
          ) : (
            <p className={ui.note}>A valid https URL shows the request here, filled with sample values.</p>
          )}
        </section>
        {aside}
      </div>
    </form>
  );
}
