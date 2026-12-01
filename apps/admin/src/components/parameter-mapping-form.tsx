'use client';
import { SearchSelect } from '@affluxa/ui';

import { useState, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { CANONICAL_TRACKING_PARAMS, validateParameterMappingWrite } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/campaign-parameters/campaign-parameters.module.css';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';

type Values = {
  source_key: string;
  destination_param: string;
  macro_template: string;
  landing_page_id: string;
  sort_order: string;
  is_required: boolean;
};

const EMPTY: Values = { source_key: '', destination_param: '', macro_template: '', landing_page_id: '', sort_order: '0', is_required: false };

function AddButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Adding…' : 'Add mapping'}
    </button>
  );
}

/**
 * Add a mapping to a profile. Posts the same fields as before to createMappingAction
 * (plus the optional landing_page_id it already accepts). Problems are shown live using
 * the server's own validateParameterMappingWrite.
 */
export function ParameterMappingForm({
  action,
  profileId,
  landingPages,
}: {
  action: (formData: FormData) => Promise<void>;
  profileId: string;
  landingPages: Array<{ id: string; label: string }>;
}) {
  const [values, setValues] = useState<Values>(EMPTY);
  const [tried, setTried] = useState(false);

  const set = (key: keyof Values) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));

  const touched = Boolean(values.source_key || values.destination_param || values.macro_template);
  const result = validateParameterMappingWrite({ ...values, profile_id: profileId });
  const error = result.ok ? null : result.error;
  const showError = error && (tried || touched);
  const normalized = (value: string) => value.trim().toLowerCase();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (error) {
      event.preventDefault();
      setTried(true);
    }
  }

  return (
    <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.card} aria-labelledby="map-add">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="map-add">
          Add mapping
        </h2>
        <span className={ui.cardNote}>keys are lowercased · a–z, 0–9, _</span>
      </div>
      <input type="hidden" name="profile_id" value={profileId} />
      <div className={styles.mapGrid}>
        <label className={ui.field} htmlFor="map-source">
          Source key *
          <input
            id="map-source"
            name="source_key"
            required
            list="map-canonical-keys"
            spellCheck={false}
            placeholder="click_id"
            value={values.source_key}
            onChange={set('source_key')}
            className={`${ui.input} ${ui.inputMono}`}
          />
          <span className={ui.fieldHint}>
            {values.source_key && !(CANONICAL_TRACKING_PARAMS as readonly string[]).includes(normalized(values.source_key))
              ? 'Custom key (not canonical)'
              : 'Canonical keys are suggested'}
          </span>
        </label>
        <label className={ui.field} htmlFor="map-dest">
          Destination param *
          <input
            id="map-dest"
            name="destination_param"
            required
            spellCheck={false}
            placeholder="cid"
            value={values.destination_param}
            onChange={set('destination_param')}
            className={`${ui.input} ${ui.inputMono}`}
          />
          <span className={ui.fieldHint}>Query parameter the landing page reads</span>
        </label>
        <label className={ui.field} htmlFor="map-macro">
          Macro template
          <input
            id="map-macro"
            name="macro_template"
            spellCheck={false}
            placeholder="{click_id}"
            maxLength={200}
            value={values.macro_template}
            onChange={set('macro_template')}
            className={`${ui.input} ${ui.inputMono}`}
          />
          <span className={ui.fieldHint}>Empty = the source value as-is</span>
        </label>
        <label className={ui.field} htmlFor="map-lp">
          Landing page
          <SearchSelect id="map-lp" name="landing_page_id" value={values.landing_page_id} onChange={set('landing_page_id')} className={ui.input}>
            <option value="">All landing pages</option>
            {landingPages.map((page) => (
              <option key={page.id} value={page.id}>
                {page.label}
              </option>
            ))}
          </SearchSelect>
        </label>
        <label className={ui.field} htmlFor="map-sort">
          Sort order
          <input id="map-sort" name="sort_order" type="number" min="0" step="1" value={values.sort_order} onChange={set('sort_order')} className={`${ui.input} ${ui.inputMono}`} />
        </label>
        <label className={styles.checkField}>
          <input
            type="checkbox"
            name="is_required"
            checked={values.is_required}
            onChange={(event) => setValues((current) => ({ ...current, is_required: event.target.checked }))}
          />
          Required
          <span className={ui.fieldHint}>flag clicks that miss it</span>
        </label>
      </div>
      <datalist id="map-canonical-keys">
        {CANONICAL_TRACKING_PARAMS.map((key) => (
          <option key={key} value={key} />
        ))}
      </datalist>
      {showError ? (
        <p className={ui.fieldError} role="alert">
          {error}
        </p>
      ) : null}
      <div className={ui.formFoot}>
        <AddButton />
        <button
          type="button"
          className={ui.btn}
          onClick={() => {
            setValues(EMPTY);
            setTried(false);
          }}
        >
          Clear
        </button>
        <span className={`${ui.note} ${ui.mono} ${ui.pushRight}`}>Changes are audited</span>
      </div>
    </form>
  );
}
