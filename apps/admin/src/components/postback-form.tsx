'use client';
import { SearchSelect } from '@affluxa/ui';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { LEAD_STATUSES, POSTBACK_EVENTS, POSTBACK_MACROS, POSTBACK_STATUSES, validatePostbackConfigWrite } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/postbacks/postbacks.module.css';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';
import { postbackPayloadFromForm } from '@/lib/postbacks/postback-payload';
import { previewUrl, templateParts, urlChecks } from '@/lib/postbacks/postback-view';

type Ref = { id: string; name: string; status?: string };

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Saving…' : 'Save postback'}
    </button>
  );
}

/**
 * New postback configuration. Posts the same fields as before to createPostbackAction
 * (fire_on as a comma-separated list); checked with validatePostbackConfigWrite first.
 * Affiliate and campaign are pickers; if the lists can't be loaded, UUID inputs remain.
 */
export function PostbackForm({
  action,
  affiliates = [],
  campaigns = [],
  campaignsTruncated = false,
}: {
  action: (formData: FormData) => Promise<void>;
  affiliates?: Ref[];
  campaigns?: Ref[];
  /** The picker only holds the newest campaigns; allow entering any campaign UUID. */
  campaignsTruncated?: boolean;
}) {
  const [name, setName] = useState('');
  const [affiliateId, setAffiliateId] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [campaignOther, setCampaignOther] = useState(false);
  const [template, setTemplate] = useState('');
  const [fireOn, setFireOn] = useState<string[]>(['lead.accepted']);
  const [fireOnStatus, setFireOnStatus] = useState<string[]>(['sold']);
  const [method, setMethod] = useState('GET');
  const [status, setStatus] = useState('active');
  const [secretHeader, setSecretHeader] = useState('');
  const [secretValue, setSecretValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const urlFocused = useRef(false);

  const checks = template.trim() ? urlChecks(template) : null;
  const preview = previewUrl(template);

  function insertMacro(macro: string) {
    const input = urlRef.current;
    const start = urlFocused.current ? input?.selectionStart ?? template.length : template.length;
    const end = urlFocused.current ? input?.selectionEnd ?? template.length : template.length;
    setTemplate(template.slice(0, start) + macro + template.slice(end));
    setError(null);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + macro.length, start + macro.length);
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const parsed = validatePostbackConfigWrite(postbackPayloadFromForm(new FormData(event.currentTarget)));
    if (!parsed.ok) {
      event.preventDefault();
      setError(parsed.error);
    }
  }

  const clear = () => setError(null);

  return (
    <div className={ui.split}>
      <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.card} aria-labelledby="pb-new">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="pb-new">
            Postback
          </h2>
          <span className={ui.cardNote}>* required</span>
        </div>
        <label className={ui.field} htmlFor="pb-name">
          <span className={ui.fieldLabel}>
            Name *<span className={ui.fieldHint}>{name.length} / 200</span>
          </span>
          <input
            id="pb-name"
            name="name"
            required
            maxLength={200}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clear();
            }}
            placeholder="Northwind Media · Sold"
            className={ui.input}
          />
        </label>
        <div className={ui.grid2}>
          <label className={ui.field} htmlFor="pb-affiliate">
            Affiliate *
            {affiliates.length ? (
              <SearchSelect
                id="pb-affiliate"
                name="affiliate_id"
                required
                value={affiliateId}
                onChange={(e) => {
                  setAffiliateId(e.target.value);
                  clear();
                }}
                className={ui.input}
              >
                <option value="" disabled>
                  Select affiliate
                </option>
                {affiliates.map((affiliate) => (
                  <option key={affiliate.id} value={affiliate.id}>
                    {affiliate.name}
                    {affiliate.status && affiliate.status !== 'active' ? ` (${affiliate.status})` : ''}
                  </option>
                ))}
              </SearchSelect>
            ) : (
              <input
                id="pb-affiliate"
                name="affiliate_id"
                required
                value={affiliateId}
                onChange={(e) => setAffiliateId(e.target.value)}
                placeholder="Affiliate UUID"
                className={`${ui.input} ${ui.inputMono}`}
              />
            )}
          </label>
          <label className={ui.field} htmlFor="pb-campaign">
            <span className={ui.fieldLabel}>
              Campaign <span className={ui.fieldHint}>· optional</span>
            </span>
            {campaigns.length ? (
              <SearchSelect
                id="pb-campaign"
                name={campaignOther ? undefined : 'campaign_id'}
                value={campaignOther ? '__other' : campaignId}
                onChange={(e) => {
                  const other = e.target.value === '__other';
                  setCampaignOther(other);
                  setCampaignId(other ? '' : e.target.value);
                }}
                className={ui.input}
              >
                <option value="">All campaigns</option>
                {campaigns.map((campaign) => (
                  <option key={campaign.id} value={campaign.id}>
                    {campaign.name}
                  </option>
                ))}
                {campaignsTruncated ? <option value="__other">Other campaign (enter UUID)…</option> : null}
              </SearchSelect>
            ) : null}
            {!campaigns.length || campaignOther ? (
              <input
                id={campaigns.length ? 'pb-campaign-uuid' : 'pb-campaign'}
                name="campaign_id"
                aria-label={campaigns.length ? 'Campaign UUID' : undefined}
                value={campaignId}
                onChange={(e) => setCampaignId(e.target.value)}
                placeholder="Campaign UUID (optional)"
                className={`${ui.input} ${ui.inputMono}`}
              />
            ) : null}
          </label>
        </div>
        <label className={ui.field} htmlFor="pb-url">
          <span className={ui.fieldLabel}>
            URL template (http or https) *<span className={ui.fieldHint}>{template.length} / 2048</span>
          </span>
          <input
            id="pb-url"
            ref={urlRef}
            name="url_template"
            required
            spellCheck={false}
            value={template}
            onFocus={() => {
              urlFocused.current = true;
            }}
            onChange={(e) => {
              setTemplate(e.target.value);
              clear();
            }}
            placeholder="https://tracker.example/pb?click={click_id}"
            aria-invalid={checks && !checks.valid ? true : undefined}
            aria-describedby="pb-url-hint"
            className={`${ui.input} ${ui.inputMono}`}
          />
          <span id="pb-url-hint" className={checks && !checks.valid ? ui.fieldError : ui.fieldHint}>
            {checks && !checks.valid ? checks.error : 'Macros are filled in per event; the host must be fixed.'}
          </span>
        </label>
        <div className={styles.fieldset}>
          <span className={styles.legend}>Allowed macros · click to add</span>
          <span className={ui.chips}>
            {POSTBACK_MACROS.map((macro) => (
              <button key={macro} type="button" className={`${ui.chip} ${ui.chipAcc}`} onClick={() => insertMacro(macro)}>
                {macro}
              </button>
            ))}
          </span>
        </div>
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Fire on *</legend>
          <input type="hidden" name="fire_on" value={fireOn.join(',')} />
          <div className={styles.toggles}>
            {POSTBACK_EVENTS.map((event) => {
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
                  <span aria-hidden="true">{on ? '✓' : '+'}</span>
                  {event}
                </button>
              );
            })}
          </div>
          {fireOn.length === 0 ? <span className={ui.fieldError}>fire_on must include at least one event.</span> : null}
        </fieldset>
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Lead status</legend>
          <input type="hidden" name="fire_on_status" value={fireOnStatus.join(',')} />
          <div className={styles.toggles}>
            {LEAD_STATUSES.map((status) => {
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
                  <span aria-hidden="true">{on ? '✓' : '+'}</span>
                  {status}
                </button>
              );
            })}
          </div>
          <span className={ui.fieldHint}>Leave empty to fire for every status of the selected events. Status changed can carry more than one status.</span>
        </fieldset>
        <div className={ui.grid2}>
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
              {POSTBACK_STATUSES.map((value) => (
                <label key={value}>
                  <input type="radio" name="status" value={value} checked={status === value} onChange={() => setStatus(value)} />
                  {value.charAt(0).toUpperCase() + value.slice(1)}
                </label>
              ))}
            </div>
          </fieldset>
          <label className={ui.field} htmlFor="pb-secret-header">
            <span className={ui.fieldLabel}>
              Secret header name <span className={ui.fieldHint}>· optional</span>
            </span>
            <input
              id="pb-secret-header"
              name="secret_header_name"
              maxLength={100}
              value={secretHeader}
              onChange={(e) => setSecretHeader(e.target.value)}
              placeholder="X-Signature"
              className={`${ui.input} ${ui.inputMono}`}
            />
          </label>
          <label className={ui.field} htmlFor="pb-secret-value">
            Secret value
            <input
              id="pb-secret-value"
              name="secret_value"
              type="password"
              maxLength={500}
              autoComplete="new-password"
              value={secretValue}
              onChange={(e) => setSecretValue(e.target.value)}
              className={ui.input}
            />
            <span className={ui.fieldHint}>Shown only on write · never returned</span>
          </label>
        </div>
        {error ? (
          <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Fix before saving:</b>
            <span>{error}</span>
          </p>
        ) : null}
        <div className={ui.formFoot}>
          <SaveButton />
          <Link href="/postbacks" className={ui.btn}>
            Cancel
          </Link>
          <span className={`${ui.note} ${ui.pushRight}`}>Creating a postback is audited</span>
        </div>
      </form>

      <div className={ui.col}>
        <section className={ui.card} aria-labelledby="pb-safety">
          <h2 className={ui.cardTitle} id="pb-safety">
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
            <p className={ui.note}>Enter a URL template to check it.</p>
          )}
          <p className={ui.note}>Checked again on the server before every dispatch (SSRF protection).</p>
        </section>
        <section className={ui.card} aria-labelledby="pb-preview">
          <div className={ui.cardHead}>
            <h2 className={ui.cardTitle} id="pb-preview">
              Preview
            </h2>
            <span className={ui.cardNote}>lead.accepted · sold · sample values</span>
          </div>
          {preview ? (
            <>
              <p className={styles.preview}>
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
            </>
          ) : (
            <p className={ui.note}>A valid http or https URL template shows the request here, filled with sample values.</p>
          )}
          {secretHeader ? <span className={ui.mono}>{secretHeader}: ••••••</span> : null}
        </section>
      </div>
    </div>
  );
}
