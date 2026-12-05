'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { DateTimePicker, SearchSelect } from '@affluxa/ui';
import {
  CAMPAIGN_STATUSES,
  HOST_BRAND_HOSTS,
  PAYOUT_MODELS,
  canTransitionCampaignStatus,
  defaultHostBrand,
  validateCampaignWrite,
  type CampaignRecord,
  type CampaignStatus,
} from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/campaigns/campaigns.module.css';
import { campaignPayloadFromForm } from '@/lib/campaigns/campaign-payload';
import { PAYOUT_MODEL_HINT, parseRegionsPreview } from '@/lib/campaigns/campaign-view';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';

type DomainOption = { id: string; hostname: string; status: string };

type Values = {
  name: string;
  vertical: string;
  category: string;
  external_campaign_id: string;
  hostname: string;
  tracking_domain_id: string;
  status: string;
  payout_amount: string;
  payout_currency: string;
  payout_model: string;
  daily_cap: string;
  total_cap: string;
  allowed_regions: string;
  availability_notes: string;
};

function initialValues(campaign?: CampaignRecord): Values {
  return {
    name: campaign?.name ?? '',
    vertical: campaign?.vertical ?? '',
    category: campaign?.category ?? '',
    external_campaign_id: campaign?.external_campaign_id ?? '',
    hostname: campaign?.hostname ?? '',
    tracking_domain_id: campaign?.tracking_domain_id ?? '',
    status: campaign?.status ?? 'draft',
    payout_amount: campaign?.payout_amount != null ? String(campaign.payout_amount) : '',
    payout_currency: campaign?.payout_currency ?? 'USD',
    payout_model: campaign?.payout_model ?? 'CPL',
    daily_cap: campaign?.daily_cap != null ? String(campaign.daily_cap) : '',
    total_cap: campaign?.total_cap != null ? String(campaign.total_cap) : '',
    allowed_regions: (campaign?.allowed_regions ?? []).join(', '),
    availability_notes: campaign?.availability_notes ?? '',
  };
}

const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Saving…' : label}
    </button>
  );
}

/** Warns before leaving with unsaved edits, except while the form is submitting. */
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
 * Campaign create/edit form. Field names are unchanged (createCampaignAction /
 * updateCampaignAction); before submitting it runs the shared validateCampaignWrite
 * on the same payload the action builds, so problems show without a round trip.
 */
export function CampaignForm({
  action,
  campaign,
  submitLabel,
  cancelHref,
  footerNote,
  showSummary,
  localDates = { starts_at: '', ends_at: '' },
  domains = [],
}: {
  action: (formData: FormData) => Promise<void>;
  campaign?: CampaignRecord;
  /** starts_at / ends_at pre-formatted on the server with toServerLocalInput. */
  localDates?: { starts_at: string; ends_at: string };
  submitLabel: string;
  /** Create form: a Cancel link instead of Discard. */
  cancelHref?: string;
  footerNote?: ReactNode;
  /** New-campaign page: live summary + checks beside the form. */
  showSummary?: boolean;
  domains?: DomainOption[];
}) {
  const [saved] = useState(() => initialValues(campaign));
  const [values, setValues] = useState(saved);
  const [resetKey, setResetKey] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const editing = Boolean(campaign);
  const dirty = (Object.keys(saved) as Array<keyof Values>).some((key) => saved[key] !== values[key]);

  const set = (key: keyof Values) => (event: { target: { value: string } }) => {
    const value = key === 'payout_currency' ? event.target.value.toUpperCase() : event.target.value;
    setValues((current) => ({ ...current, [key]: value }));
    setSubmitError(null);
  };

  const regions = parseRegionsPreview(values.allowed_regions);
  const daily = values.daily_cap.trim() === '' ? null : Number(values.daily_cap);
  const total = values.total_cap.trim() === '' ? null : Number(values.total_cap);
  const capsError =
    daily != null && total != null && Number.isFinite(daily) && Number.isFinite(total) && daily > total
      ? 'daily_cap cannot exceed total_cap.'
      : null;
  const currencyError = values.payout_currency && !/^[A-Za-z]{3}$/.test(values.payout_currency) ? 'payout_currency must be a 3-letter code.' : null;
  const amount = values.payout_amount.trim() === '' ? null : Number(values.payout_amount);
  const payPreview =
    amount != null && Number.isFinite(amount)
      ? `${amount.toFixed(2)} ${values.payout_currency || 'USD'} ${PAYOUT_MODEL_HINT[values.payout_model] ?? ''}`.trim()
      : `No default amount · ${values.payout_model}`;
  const currentStatus = campaign?.status;
  const statusAllowed = (status: string) =>
    !currentStatus || canTransitionCampaignStatus(currentStatus, status as CampaignStatus);
  const statusError = currentStatus && !statusAllowed(values.status) ? `Invalid status transition from ${currentStatus} to ${values.status}.` : null;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const payload = campaignPayloadFromForm(new FormData(event.currentTarget));
    const parsed = validateCampaignWrite(payload);
    const error = parsed.ok ? statusError : parsed.error;
    if (error) {
      event.preventDefault();
      setSubmitError(error);
    }
  }

  const checks = [
    { ok: Boolean(values.name.trim()), text: values.name.trim() ? 'Name set' : 'Add a campaign name' },
    { ok: Boolean(values.hostname), text: values.hostname ? 'Host set' : 'Choose the host this campaign is offered on' },
    { ok: amount != null, text: amount != null ? 'Default payout set' : 'No default payout — set one or per assignment' },
    { ok: !regions.invalid.length, text: regions.invalid.length ? `Invalid region codes: ${regions.invalid.join(', ')}` : regions.codes.length ? `${regions.codes.length} regions` : 'All regions' },
    { ok: !capsError, text: capsError ?? (daily == null && total == null ? 'No caps (unlimited)' : 'Caps valid') },
  ];

  const form = (
    <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.col}>
      <LeaveGuard enabled={editing && dirty} />
      {campaign ? <input type="hidden" name="id" value={campaign.id} /> : null}

      <section className={ui.card} aria-labelledby="cmp-config">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="cmp-config">
            Campaign configuration
          </h2>
          {editing && dirty ? <span className={ui.dirty}>Unsaved changes</span> : <span className={ui.cardNote}>* required</span>}
        </div>
        <div className={ui.grid2}>
          <label className={`${ui.field} ${ui.span2}`} htmlFor="cmp-name">
            Campaign name *
            <input id="cmp-name" name="name" required maxLength={200} value={values.name} onChange={set('name')} placeholder="e.g. Solar NL" className={ui.input} />
          </label>
          <label className={ui.field} htmlFor="cmp-vertical">
            Vertical
            <input id="cmp-vertical" name="vertical" value={values.vertical} onChange={set('vertical')} placeholder="Solar" className={ui.input} />
          </label>
          <label className={ui.field} htmlFor="cmp-category">
            Category
            <input id="cmp-category" name="category" value={values.category} onChange={set('category')} placeholder="Residential" className={ui.input} />
          </label>
          <label className={ui.field} htmlFor="cmp-external">
            External campaign ID
            <input
              id="cmp-external"
              name="external_campaign_id"
              value={values.external_campaign_id}
              onChange={set('external_campaign_id')}
              placeholder="CI4-…"
              className={`${ui.input} ${ui.inputMono}`}
            />
            <span className={ui.fieldHint}>Must be unique · maps leads from CI4</span>
          </label>
          <label className={ui.field} htmlFor="cmp-host">
            Host *
            <SearchSelect id="cmp-host" name="hostname" required value={values.hostname} onChange={set('hostname')} className={ui.input}>
              <option value="">Select a host</option>
              {HOST_BRAND_HOSTS.map((host) => (
                <option key={host} value={host}>
                  {defaultHostBrand(host)?.label ?? host} · {host}
                </option>
              ))}
            </SearchSelect>
            <span className={ui.fieldHint}>Employees and partners on this host see the campaign. Admins see every host.</span>
          </label>
          <label className={ui.field} htmlFor="cmp-domain">
            Tracking domain
            <SearchSelect id="cmp-domain" name="tracking_domain_id" value={values.tracking_domain_id} onChange={set('tracking_domain_id')} className={ui.input}>
              <option value="">App host (no custom domain)</option>
              {domains.map((domain) => (
                <option key={domain.id} value={domain.id}>
                  {domain.hostname} · {domain.status === 'active' ? 'ready' : domain.status === 'disabled' ? 'disabled' : 'not ready'}
                </option>
              ))}
            </SearchSelect>
            <span className={ui.fieldHint}>Partner links use this host after it verifies. Pending domains can be saved, but they do not redirect until ready.</span>
          </label>
          <label className={ui.field} htmlFor="cmp-status">
            Status
            <SearchSelect id="cmp-status" name="status" value={values.status} onChange={set('status')} className={ui.input} aria-invalid={statusError ? true : undefined}>
              {CAMPAIGN_STATUSES.map((status) => {
                const allowed = statusAllowed(status);
                return (
                  <option key={status} value={status} disabled={!allowed}>
                    {cap(status)}
                    {currentStatus === status ? ' (current)' : !allowed ? ' — not allowed' : ''}
                  </option>
                );
              })}
            </SearchSelect>
            <span className={statusError ? ui.fieldError : ui.fieldHint}>
              {statusError ??
                (currentStatus
                  ? `Allowed from ${currentStatus}: ${CAMPAIGN_STATUSES.filter((s) => s !== currentStatus && statusAllowed(s)).join(', ') || 'none (terminal)'}`
                  : 'New campaigns usually start as draft')}
            </span>
          </label>
        </div>
      </section>

      <section className={ui.card} aria-labelledby="cmp-payout">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="cmp-payout">
            Payout
          </h2>
          <span className={ui.cardNote}>Default for every affiliate · override per assignment</span>
        </div>
        <div className={styles.grid3}>
          <label className={ui.field} htmlFor="cmp-amount">
            Payout amount
            <input
              id="cmp-amount"
              name="payout_amount"
              type="number"
              step="0.01"
              min="0"
              value={values.payout_amount}
              onChange={set('payout_amount')}
              placeholder="0.00"
              className={`${ui.input} ${ui.inputMono}`}
            />
          </label>
          <label className={ui.field} htmlFor="cmp-currency">
            Payout currency
            <input
              id="cmp-currency"
              name="payout_currency"
              value={values.payout_currency}
              onChange={set('payout_currency')}
              maxLength={3}
              placeholder="USD"
              aria-invalid={currencyError ? true : undefined}
              className={`${ui.input} ${ui.inputMono}`}
            />
            {currencyError ? <span className={ui.fieldError}>{currencyError}</span> : null}
          </label>
          <label className={ui.field} htmlFor="cmp-model">
            Payout model
            <SearchSelect id="cmp-model" name="payout_model" value={values.payout_model} onChange={set('payout_model')} className={ui.input}>
              {PAYOUT_MODELS.map((model) => (
                <option key={model} value={model}>
                  {model}
                </option>
              ))}
            </SearchSelect>
          </label>
        </div>
        <div className={styles.preview}>
          <span>Affiliates earn by default</span>
          <b>{payPreview}</b>
        </div>
      </section>

      <section className={ui.card} aria-labelledby="cmp-availability">
        <div className={ui.cardHead}>
          <h2 className={ui.cardTitle} id="cmp-availability">
            Availability
          </h2>
          <span className={ui.cardNote}>Leave caps empty for unlimited</span>
        </div>
        <div className={ui.grid2}>
          <label className={ui.field} htmlFor="cmp-daily">
            Daily cap
            <input id="cmp-daily" name="daily_cap" type="number" min="0" step="1" value={values.daily_cap} onChange={set('daily_cap')} placeholder="Unlimited" className={`${ui.input} ${ui.inputMono}`} aria-invalid={capsError ? true : undefined} />
          </label>
          <label className={ui.field} htmlFor="cmp-total">
            Total cap
            <input id="cmp-total" name="total_cap" type="number" min="0" step="1" value={values.total_cap} onChange={set('total_cap')} placeholder="Unlimited" className={`${ui.input} ${ui.inputMono}`} aria-invalid={capsError ? true : undefined} />
            {capsError ? <span className={ui.fieldError}>{capsError}</span> : null}
          </label>
          <label className={`${ui.field} ${ui.span2}`} htmlFor="cmp-regions">
            Allowed regions (ISO-2, comma-separated)
            <input
              id="cmp-regions"
              name="allowed_regions"
              value={values.allowed_regions}
              onChange={set('allowed_regions')}
              placeholder="US, CA, GB"
              aria-invalid={regions.invalid.length ? true : undefined}
              aria-describedby="cmp-regions-hint"
              className={`${ui.input} ${ui.inputMono}`}
            />
            <span id="cmp-regions-hint" className={styles.regionRow}>
              {regions.codes.map((code) => (
                <span key={code} className={`${ui.chip} ${ui.chipAcc}`}>
                  {code}
                </span>
              ))}
              {regions.invalid.map((code) => (
                <span key={`bad-${code}`} className={`${ui.chip} ${ui.chipBad}`}>
                  {code}
                </span>
              ))}
              <span className={regions.invalid.length ? ui.fieldError : ui.fieldHint}>
                {regions.invalid.length ? 'Use 2-letter ISO codes, e.g. NL, DE, GB' : regions.codes.length ? 'Duplicates are removed on save' : 'Empty = all regions'}
              </span>
            </span>
          </label>
          <div key={`starts-${resetKey}`} className={styles.picker}>
            <DateTimePicker label="Starts at" name="starts_at" defaultValue={localDates.starts_at} />
          </div>
          <div key={`ends-${resetKey}`} className={styles.picker}>
            <DateTimePicker label="Ends at" name="ends_at" defaultValue={localDates.ends_at} />
          </div>
          <label className={`${ui.field} ${ui.span2}`} htmlFor="cmp-notes">
            <span className={ui.fieldLabel}>
              Availability notes
              <span className={ui.fieldHint}>{values.availability_notes.replace(/\r?\n/g, '\r\n').length.toLocaleString('en-GB')} / 5,000</span>
            </span>
            <textarea
              id="cmp-notes"
              name="availability_notes"
              rows={3}
              value={values.availability_notes}
              onChange={set('availability_notes')}
              placeholder="Eligibility, exclusions, hours…"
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
              onClick={() => {
                setValues(saved);
                setSubmitError(null);
                setResetKey((key) => key + 1);
              }}
            >
              Discard
            </button>
          )}
          {footerNote ? <span className={`${ui.note} ${ui.pushRight}`}>{footerNote}</span> : null}
        </div>
      </section>
    </form>
  );

  if (!showSummary) return form;

  return (
    <div className={ui.split}>
      {form}
      <section className={`${ui.card} ${styles.sticky}`} aria-labelledby="cmp-summary">
        <h2 className={ui.cardTitle} id="cmp-summary">
          Summary
        </h2>
        <dl className={ui.kv}>
          <dt>Campaign</dt>
          <dd>
            <b>{values.name.trim() || '—'}</b>
          </dd>
          <dt>Host</dt>
          <dd>
            <b>{values.hostname ? (defaultHostBrand(values.hostname)?.label ?? values.hostname) : '—'}</b>
          </dd>
          <dt>Status</dt>
          <dd>
            <b>{cap(values.status)}</b>
          </dd>
          <dt>Payout</dt>
          <dd>
            <b>{payPreview}</b>
          </dd>
          <dt>Caps</dt>
          <dd>
            <b>
              {daily ?? 'unlimited'} / day · {total ?? 'unlimited'} total
            </b>
          </dd>
          <dt>Regions</dt>
          <dd>
            <b>{regions.codes.length ? regions.codes.join(', ') : 'All'}</b>
          </dd>
        </dl>
        <div>
          <span className={ui.eyebrow}>Checks</span>
          <ul className={styles.checks}>
            {checks.map((check) => (
              <li key={check.text} className={check.ok ? styles.checkOk : styles.checkWarn}>
                <b aria-hidden="true">{check.ok ? '✓' : '!'}</b>
                <span>{check.text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className={styles.softBox}>
          After creating, you land on the campaign. Then <b>assign affiliates</b>, attach <b>landing pages</b> and a <b>parameter profile</b> before
          activating.
        </p>
      </section>
    </div>
  );
}
