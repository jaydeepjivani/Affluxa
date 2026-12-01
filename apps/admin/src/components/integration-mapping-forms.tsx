'use client';
import { SearchSelect } from '@affluxa/ui';

import { useState, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import {
  CANONICAL_LEAD_TARGETS,
  FIELD_MAPPING_TYPES,
  LEAD_STATUSES,
  PROTECTED_MAPPING_TARGETS,
  validateFieldMappingWrite,
  validateStatusMappingWrite,
} from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/integrations/integrations.module.css';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';

type Action = (formData: FormData) => Promise<void>;

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Saving…' : label}
    </button>
  );
}

/**
 * Field mapping upsert. Posts integration_id, kind=field, source_path, target_path,
 * value_type, required (checkbox "on") and default_value — validated with the server's
 * validateFieldMappingWrite before submit.
 */
export function IntegrationFieldMappingForm({ integrationId, action }: { integrationId: string; action: Action }) {
  const [values, setValues] = useState({ source_path: '', target_path: '', value_type: 'string', required: false, default_value: '' });
  const [error, setError] = useState<string | null>(null);
  const set = (key: 'source_path' | 'target_path' | 'value_type' | 'default_value') => (event: { target: { value: string } }) => {
    const value = event.target.value;
    setValues((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const check = validateFieldMappingWrite(values);
    if (!check.ok) {
      event.preventDefault();
      setError(check.error);
    }
  }

  return (
    <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.col} style={{ gap: 12 }} aria-label="Add field mapping">
      <input type="hidden" name="integration_id" value={integrationId} />
      <input type="hidden" name="kind" value="field" />
      <div className={ui.grid2}>
        <label className={ui.field}>
          source_path *
          <input
            name="source_path"
            required
            className={`${ui.input} ${ui.inputMono}`}
            value={values.source_path}
            onChange={set('source_path')}
            placeholder="lead.status"
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
        <label className={ui.field}>
          target_path *
          <input
            name="target_path"
            required
            className={`${ui.input} ${ui.inputMono}`}
            value={values.target_path}
            onChange={set('target_path')}
            placeholder="status"
            autoCapitalize="none"
            spellCheck={false}
            list={`targets-${integrationId}`}
          />
          <datalist id={`targets-${integrationId}`}>
            {CANONICAL_LEAD_TARGETS.map((target) => (
              <option key={target} value={target} />
            ))}
          </datalist>
        </label>
      </div>
      <div className={styles.grid3}>
        <label className={ui.field}>
          Type
          <SearchSelect name="value_type" className={ui.input} value={values.value_type} onChange={set('value_type')}>
            {FIELD_MAPPING_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </SearchSelect>
        </label>
        <label className={ui.field}>
          Default
          <input
            name="default_value"
            className={`${ui.input} ${ui.inputMono}`}
            value={values.default_value}
            onChange={set('default_value')}
            placeholder="optional"
          />
        </label>
        <label className={styles.check} style={{ alignSelf: 'end', minHeight: 42 }}>
          <input
            type="checkbox"
            name="required"
            checked={values.required}
            onChange={(event) => setValues((current) => ({ ...current, required: event.target.checked }))}
          />
          Required
        </label>
      </div>
      <div className={ui.field}>
        Targets
        <div className={styles.targets}>
          {CANONICAL_LEAD_TARGETS.map((target) => (
            <button
              key={target}
              type="button"
              className={`${ui.chip} ${values.target_path === target ? ui.chipAcc : ''}`}
              aria-pressed={values.target_path === target}
              onClick={() => {
                setValues((current) => ({ ...current, target_path: target }));
                setError(null);
              }}
            >
              {target}
            </button>
          ))}
        </div>
        <span className={ui.fieldHint}>Protected (never mappable): {PROTECTED_MAPPING_TARGETS.join(', ')}.</span>
      </div>
      {error ? (
        <span className={ui.fieldError} role="alert">
          {error}
        </span>
      ) : null}
      <div>
        <Submit label="Save field mapping" />
      </div>
    </form>
  );
}

/** Status mapping upsert: integration_id, kind=status, source_status, target_status. */
export function IntegrationStatusMappingForm({ integrationId, action }: { integrationId: string; action: Action }) {
  const [values, setValues] = useState({ source_status: '', target_status: 'accepted' });
  const [error, setError] = useState<string | null>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const check = validateStatusMappingWrite(values);
    if (!check.ok) {
      event.preventDefault();
      setError(check.error);
    }
  }

  return (
    <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.col} style={{ gap: 12 }} aria-label="Add status mapping">
      <input type="hidden" name="integration_id" value={integrationId} />
      <input type="hidden" name="kind" value="status" />
      <div className={styles.inlineForm}>
        <label className={`${ui.field} ${styles.field}`}>
          source_status *
          <input
            name="source_status"
            required
            className={`${ui.input} ${ui.inputMono}`}
            value={values.source_status}
            onChange={(event) => {
              setValues((current) => ({ ...current, source_status: event.target.value }));
              setError(null);
            }}
            placeholder="e.g. approved"
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
        <label className={`${ui.field} ${styles.field}`}>
          target_status
          <SearchSelect
            name="target_status"
            className={ui.input}
            value={values.target_status}
            onChange={(event) => setValues((current) => ({ ...current, target_status: event.target.value }))}
          >
            {LEAD_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </SearchSelect>
        </label>
        <Submit label="Save status mapping" />
      </div>
      {error ? (
        <span className={ui.fieldError} role="alert">
          {error}
        </span>
      ) : null}
    </form>
  );
}
