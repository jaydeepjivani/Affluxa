'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { INTEGRATION_STATUSES, validateIntegrationWrite } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/integrations/integrations.module.css';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';
import { INTEGRATION_PERMISSION_NOTES, cap, integrationPayloadFromForm, slugify } from '@/lib/integration/integration-view';

type Defaults = {
  name?: string;
  slug?: string;
  status?: string;
  description?: string;
  rate_limit_per_minute?: number;
  ip_allowlist?: string[];
};

type Field = 'name' | 'slug' | 'status' | 'rate_limit_per_minute' | 'ip_allowlist';

const STATUS_NOTES: Record<string, string> = {
  active: 'Accepts CI4 calls',
  inactive: 'Calls get 403',
  suspended: 'Calls get 403',
};

/** Which input a shared-validator error belongs to. */
function fieldOf(error: string): Field | null {
  if (error.startsWith('name')) return 'name';
  if (error.startsWith('slug')) return 'slug';
  if (error.startsWith('status')) return 'status';
  if (error.startsWith('rate_limit')) return 'rate_limit_per_minute';
  if (error.startsWith('ip_allowlist') || error.startsWith('Invalid IP')) return 'ip_allowlist';
  return null;
}

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Saving…' : label}
    </button>
  );
}

/**
 * Create an integration. Posts the same fields as before (name, slug, status, description,
 * rate_limit_per_minute, ip_allowlist) to the given action; live validation runs the
 * server's own validateIntegrationWrite on the payload the action builds.
 */
export function IntegrationForm({
  action,
  defaults,
  submitLabel = 'Create integration',
  cancelHref = '/integrations',
}: {
  action: (formData: FormData) => Promise<void>;
  defaults?: Defaults;
  submitLabel?: string;
  cancelHref?: string;
}) {
  const [values, setValues] = useState({
    name: defaults?.name ?? '',
    slug: defaults?.slug ?? '',
    status: defaults?.status ?? 'active',
    description: defaults?.description ?? '',
    rate_limit_per_minute: String(defaults?.rate_limit_per_minute ?? 120),
    ip_allowlist: (defaults?.ip_allowlist ?? []).join(', '),
  });
  const [slugTouched, setSlugTouched] = useState(Boolean(defaults?.slug));
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);

  const payload = integrationPayloadFromForm((name) => values[name as keyof typeof values] ?? null);
  const check = validateIntegrationWrite(payload);
  const errorField = check.ok ? null : fieldOf(check.error);
  const show = (field: Field) => !check.ok && errorField === field && (submitted || touched.has(field));
  const errorFor = (field: Field) => (show(field) && !check.ok ? check.error : null);

  const set = (key: keyof typeof values) => (event: { target: { value: string } }) => {
    const value = event.target.value;
    setValues((current) => {
      const next = { ...current, [key]: value };
      if (key === 'name' && !slugTouched) next.slug = slugify(value);
      return next;
    });
  };
  const touch = (key: string) => () => setTouched((current) => new Set(current).add(key));

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    setSubmitted(true);
    if (!check.ok) event.preventDefault();
  }

  const nameError = errorFor('name');
  const slugError = errorFor('slug');
  const rateError = errorFor('rate_limit_per_minute');
  const ipError = errorFor('ip_allowlist');
  const statusError = errorFor('status');

  return (
    <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.card} aria-labelledby="int-form" noValidate>
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="int-form">
          Integration
        </h2>
        <span className={ui.cardNote}>* required</span>
      </div>
      <div className={ui.grid2}>
        <label className={ui.field} htmlFor="int-name">
          <span className={ui.fieldLabel}>
            Name *<span className={ui.fieldHint}>{values.name.trim().length} / 120</span>
          </span>
          <input
            id="int-name"
            name="name"
            required
            maxLength={120}
            className={ui.input}
            value={values.name}
            onChange={set('name')}
            onBlur={touch('name')}
            placeholder="CI4 production"
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? 'int-name-err' : undefined}
          />
          {nameError ? (
            <span className={ui.fieldError} id="int-name-err" role="alert">
              {nameError}
            </span>
          ) : null}
        </label>
        <label className={ui.field} htmlFor="int-slug">
          <span className={ui.fieldLabel}>
            Slug *<span className={ui.fieldHint}>{slugTouched ? 'lowercase kebab-case, max 64' : 'from the name · lowercase kebab-case'}</span>
          </span>
          <input
            id="int-slug"
            name="slug"
            required
            className={`${ui.input} ${ui.inputMono}`}
            value={values.slug}
            onChange={(event) => {
              setSlugTouched(true);
              set('slug')(event);
            }}
            onBlur={touch('slug')}
            placeholder="ci4-production"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={slugError ? true : undefined}
            aria-describedby={slugError ? 'int-slug-err' : 'int-slug-hint'}
          />
          {slugError ? (
            <span className={ui.fieldError} id="int-slug-err" role="alert">
              {slugError}
            </span>
          ) : (
            <span className={ui.fieldHint} id="int-slug-hint">
              CI4 is configured with it. Must be unique.
            </span>
          )}
        </label>
        <label className={`${ui.field} ${ui.span2}`} htmlFor="int-description">
          Description
          <textarea
            id="int-description"
            name="description"
            rows={3}
            className={`${ui.input} ${ui.textarea}`}
            value={values.description}
            onChange={set('description')}
            placeholder="What sends leads through this integration"
          />
        </label>
        <fieldset className={`${styles.fieldset} ${ui.span2}`}>
          <legend className={styles.legend}>Status</legend>
          <div className={styles.segmented}>
            {INTEGRATION_STATUSES.map((status) => (
              <label key={status}>
                <input type="radio" name="status" value={status} checked={values.status === status} onChange={set('status')} />
                {cap(status)}
                <span className={ui.fieldHint}> · {STATUS_NOTES[status]}</span>
              </label>
            ))}
          </div>
          {statusError ? <span className={ui.fieldError}>{statusError}</span> : null}
        </fieldset>
        <label className={ui.field} htmlFor="int-rate">
          <span className={ui.fieldLabel}>
            Rate limit / minute<span className={ui.fieldHint}>1–10000</span>
          </span>
          <input
            id="int-rate"
            name="rate_limit_per_minute"
            type="number"
            min={1}
            max={10000}
            className={ui.input}
            value={values.rate_limit_per_minute}
            onChange={set('rate_limit_per_minute')}
            onBlur={touch('rate_limit_per_minute')}
            aria-invalid={rateError ? true : undefined}
          />
          {rateError ? (
            <span className={ui.fieldError} role="alert">
              {rateError}
            </span>
          ) : null}
        </label>
        <label className={ui.field} htmlFor="int-ips">
          <span className={ui.fieldLabel}>
            IP allowlist<span className={ui.fieldHint}>comma-separated IPs or CIDR; empty = any IP</span>
          </span>
          <input
            id="int-ips"
            name="ip_allowlist"
            className={`${ui.input} ${ui.inputMono}`}
            value={values.ip_allowlist}
            onChange={set('ip_allowlist')}
            onBlur={touch('ip_allowlist')}
            placeholder="203.0.113.10"
            aria-invalid={ipError ? true : undefined}
          />
          {ipError ? (
            <span className={ui.fieldError} role="alert">
              {ipError}
            </span>
          ) : null}
        </label>
        <div className={`${ui.field} ${ui.span2}`}>
          Permissions
          <div className={ui.chips}>
            {Object.entries(INTEGRATION_PERMISSION_NOTES).map(([key, note]) => (
              <span key={key} className={`${ui.chip} ${ui.chipAcc}`} title={note}>
                {key}
              </span>
            ))}
          </div>
          <span className={ui.fieldHint}>New integrations are granted all three: create/update leads, send lead events, call the health check.</span>
        </div>
      </div>
      {submitted && !check.ok && !errorField ? (
        <div className={`${ui.banner} ${ui.bannerBad}`} role="alert">
          <b>Check the form</b>
          <span>{check.error}</span>
        </div>
      ) : null}
      <div className={ui.formFoot}>
        <SubmitButton label={submitLabel} />
        <Link href={cancelHref} className={ui.btn}>
          Cancel
        </Link>
        <span className={`${ui.note} ${ui.pushRight}`}>Audited as integration.create</span>
      </div>
    </form>
  );
}
