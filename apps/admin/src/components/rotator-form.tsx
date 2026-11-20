'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { ROTATOR_STATUSES, normalizeRotatorSlug, validateRotatorWrite } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/rotators/rotators.module.css';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';
import { rotatorPayloadFromForm } from '@/lib/rotators/rotator-payload';
import { cap } from '@/lib/rotators/rotator-view';

type CampaignRef = { id: string; name: string; status?: string };

export type RotatorFormValues = {
  id?: string;
  name: string;
  slug: string;
  status: string;
  timezone: string;
  notes: string;
  campaign_ids: string[];
};

const EMPTY: RotatorFormValues = { name: '', slug: '', status: 'draft', timezone: 'UTC', notes: '', campaign_ids: [] };

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Saving…' : label}
    </button>
  );
}

const same = (a: RotatorFormValues, b: RotatorFormValues) =>
  a.name === b.name &&
  a.slug === b.slug &&
  a.status === b.status &&
  a.timezone === b.timezone &&
  a.notes === b.notes &&
  a.campaign_ids.join(',') === b.campaign_ids.join(',');

/**
 * Create (/rotators/new) or edit (Configuration on /rotators/[id]) a rotator. Posts the
 * same fields as before — id (edit), name, slug, status, timezone, campaign_ids
 * (comma-separated), notes — and checks them with validateRotatorWrite first.
 */
export function RotatorForm({
  mode,
  action,
  initial = EMPTY,
  campaigns = [],
  timezones = [],
}: {
  mode: 'create' | 'edit';
  action: (formData: FormData) => Promise<void>;
  initial?: RotatorFormValues;
  /** Campaign picker options; when empty, campaign IDs are typed as before. */
  campaigns?: CampaignRef[];
  /** IANA timezones for the picker (computed on the server). */
  timezones?: string[];
}) {
  const [values, setValues] = useState<RotatorFormValues>(initial);
  const [campaignText, setCampaignText] = useState(initial.campaign_ids.join(','));
  const [error, setError] = useState<string | null>(null);
  const [extraId, setExtraId] = useState('');
  const dirty = mode === 'edit' && !same(values, initial);
  const set = (patch: Partial<RotatorFormValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setError(null);
  };

  // Warn before leaving with unsaved configuration edits.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const pickList = campaigns.length > 0;
  const known = new Set(campaigns.map((c) => c.id));
  const campaignOptions = [
    ...campaigns,
    ...values.campaign_ids.filter((id) => !known.has(id)).map((id) => ({ id, name: `${id.slice(0, 8)}…` })),
  ];
  const campaignIds = pickList ? values.campaign_ids.join(',') : campaignText;
  const slugPreview = normalizeRotatorSlug(values.slug || values.name);
  const tzValid = (() => {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: values.timezone.trim() || 'UTC' });
      return true;
    } catch {
      return false;
    }
  })();

  function addExtra() {
    const id = extraId.trim();
    if (!id) return;
    if (!values.campaign_ids.includes(id)) set({ campaign_ids: [...values.campaign_ids, id] });
    setExtraId('');
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const parsed = validateRotatorWrite(rotatorPayloadFromForm(new FormData(event.currentTarget)));
    if (!parsed.ok) {
      event.preventDefault();
      setError(parsed.error);
    }
  }

  const idp = mode === 'create' ? 'rn' : 'rc';
  const form = (
    <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.card} aria-labelledby={`${idp}-title`}>
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id={`${idp}-title`}>
          {mode === 'create' ? 'Rotator' : 'Configuration'}
        </h2>
        {dirty ? <span className={styles.dirty}>Unsaved changes</span> : <span className={ui.cardNote}>* required</span>}
      </div>
      {values.id ? <input type="hidden" name="id" value={values.id} /> : null}
      <label className={ui.field} htmlFor={`${idp}-name`}>
        <span className={ui.fieldLabel}>
          Name *<span className={ui.fieldHint}>{values.name.length} / 200</span>
        </span>
        <input
          id={`${idp}-name`}
          name="name"
          required
          maxLength={200}
          value={values.name}
          onChange={(e) => set({ name: e.target.value })}
          placeholder="Solar NL · Mixed traffic"
          className={ui.input}
        />
      </label>
      <label className={ui.field} htmlFor={`${idp}-slug`}>
        <span className={ui.fieldLabel}>
          Slug{mode === 'edit' ? ' *' : ''}
          {mode === 'create' ? <span className={ui.fieldHint}>· optional, from the name</span> : null}
        </span>
        <span className={styles.prefixInput}>
          <span aria-hidden="true">/r/</span>
          <input
            id={`${idp}-slug`}
            name="slug"
            required={mode === 'edit'}
            maxLength={80}
            spellCheck={false}
            value={values.slug}
            onChange={(e) => set({ slug: e.target.value })}
            placeholder={mode === 'create' ? normalizeRotatorSlug(values.name) || 'us-offers' : undefined}
            className={`${ui.input} ${ui.inputMono}`}
          />
        </span>
        <span className={ui.fieldHint}>
          {slugPreview ? (
            <>
              Saved as <span className={ui.mono}>/r/{slugPreview}</span> · lowercase, hyphens, max 80
            </>
          ) : (
            'Lowercase letters, numbers and hyphens; max 80.'
          )}
        </span>
      </label>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Status</legend>
        <div className={styles.segmented}>
          {ROTATOR_STATUSES.map((status) => (
            <label key={status}>
              <input type="radio" name="status" value={status} checked={values.status === status} onChange={() => set({ status })} />
              {cap(status)}
            </label>
          ))}
        </div>
      </fieldset>
      <label className={ui.field} htmlFor={`${idp}-tz`}>
        Timezone
        <input
          id={`${idp}-tz`}
          name="timezone"
          list={`${idp}-tz-list`}
          spellCheck={false}
          value={values.timezone}
          onChange={(e) => set({ timezone: e.target.value })}
          aria-invalid={tzValid ? undefined : true}
          className={`${ui.input} ${ui.inputMono}`}
        />
        <datalist id={`${idp}-tz-list`}>
          {timezones.map((tz) => (
            <option key={tz} value={tz} />
          ))}
        </datalist>
        <span className={tzValid ? ui.fieldHint : ui.fieldError}>
          {tzValid ? 'IANA timezone; caps reset at midnight here.' : 'Unknown timezone — use an IANA name such as Europe/Amsterdam.'}
        </span>
      </label>
      {pickList ? (
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Campaigns</legend>
          <input type="hidden" name="campaign_ids" value={campaignIds} />
          <div className={styles.toggles}>
            {campaignOptions.map((campaign) => {
              const on = values.campaign_ids.includes(campaign.id);
              return (
                <button
                  key={campaign.id}
                  type="button"
                  className={styles.toggle}
                  aria-pressed={on}
                  onClick={() =>
                    set({ campaign_ids: on ? values.campaign_ids.filter((id) => id !== campaign.id) : [...values.campaign_ids, campaign.id] })
                  }
                >
                  <span aria-hidden="true">{on ? '✓' : '+'}</span>
                  {campaign.name}
                </button>
              );
            })}
          </div>
          <span className={styles.addById}>
            <input
              aria-label="Add a campaign by ID"
              value={extraId}
              onChange={(e) => setExtraId(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addExtra();
                }
              }}
              placeholder="Not listed? Campaign UUID"
              className={`${ui.input} ${ui.inputMono}`}
            />
            <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={addExtra} disabled={!extraId.trim()}>
              Add
            </button>
          </span>
          <span className={ui.fieldHint}>Landing pages of these campaigns can be added as destinations.</span>
        </fieldset>
      ) : (
        <label className={ui.field} htmlFor={`${idp}-campaigns`}>
          Campaign IDs (comma-separated UUIDs)
          <input
            id={`${idp}-campaigns`}
            name="campaign_ids"
            value={campaignText}
            onChange={(e) => {
              setCampaignText(e.target.value);
              setError(null);
            }}
            className={`${ui.input} ${ui.inputMono}`}
          />
        </label>
      )}
      <label className={ui.field} htmlFor={`${idp}-notes`}>
        <span className={ui.fieldLabel}>
          Notes<span className={ui.fieldHint}>{values.notes.length} / 5000</span>
        </span>
        <textarea
          id={`${idp}-notes`}
          name="notes"
          rows={3}
          maxLength={5000}
          value={values.notes}
          onChange={(e) => set({ notes: e.target.value })}
          placeholder="Traffic sources, owner, anything the team should know"
          className={`${ui.input} ${ui.textarea}`}
        />
      </label>
      {error ? (
        <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
          <b>Fix before saving:</b>
          <span>{error}</span>
        </p>
      ) : null}
      <div className={ui.formFoot}>
        <Submit label={mode === 'create' ? 'Create rotator' : 'Save rotator'} />
        {mode === 'create' ? (
          <Link href="/rotators" className={ui.btn}>
            Cancel
          </Link>
        ) : (
          <button
            type="button"
            className={ui.btn}
            disabled={!dirty}
            onClick={() => {
              setValues(initial);
              setCampaignText(initial.campaign_ids.join(','));
              setError(null);
            }}
          >
            Discard
          </button>
        )}
      </div>
    </form>
  );

  if (mode === 'edit') return form;

  const chosen = campaignOptions.filter((c) => values.campaign_ids.includes(c.id));
  return (
    <div className={ui.split}>
      {form}
      <div className={ui.col}>
        <section className={ui.card} aria-labelledby="rn-link">
          <h2 className={ui.cardTitle} id="rn-link">
            Public link
          </h2>
          <p className={styles.bigLink}>/r/{slugPreview || 'your-slug'}</p>
          <dl className={styles.summary}>
            <dt>Status</dt>
            <dd>
              <b>{cap(values.status)}</b>
            </dd>
            <dt>Business day</dt>
            <dd>
              <b>{tzValid ? values.timezone.trim() || 'UTC' : '—'}</b>
            </dd>
            <dt>Campaigns</dt>
            <dd>
              <b>{pickList ? (chosen.length ? chosen.map((c) => c.name).join(', ') : 'None') : campaignText ? 'Entered' : 'None'}</b>
            </dd>
          </dl>
          <ol className={ui.steps}>
            {[
              'Create the rotator (draft is fine).',
              'Add weighted destinations from the campaigns’ landing pages.',
              'Add one fallback for when caps run out.',
              `Activate, then share /r/${slugPreview || 'your-slug'}.`,
            ].map((text, index) => (
              <li key={text} className={ui.step}>
                <span className={ui.stepNum}>{index + 1}</span>
                <span className={ui.stepText}>{text}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
