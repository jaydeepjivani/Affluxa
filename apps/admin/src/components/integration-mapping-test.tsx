'use client';

import { useState } from 'react';
import { DEFAULT_IDENTITY_MAPPING, type MappingConfig } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/integrations/integrations.module.css';
import { SAMPLE_LEAD_PAYLOAD, mappedRows, testMappingSample } from '@/lib/integration/integration-view';

/**
 * Dry-run a POST /leads body against the integration's mappings, in the browser.
 * Uses the same validateLeadSyncPayload + applyFieldMappings as the ingest route, then the same
 * overlay onto the validated lead (overlayMappedLead); nothing is saved or sent.
 */
export function IntegrationMappingTest({ config }: { config: MappingConfig }) {
  const [sample, setSample] = useState(SAMPLE_LEAD_PAYLOAD);
  const result = testMappingSample(sample, config, DEFAULT_IDENTITY_MAPPING);

  return (
    <div className={ui.col} style={{ gap: 12 }}>
      <label className={ui.field}>
        <span className={ui.fieldLabel}>
          Sample CI4 body<span className={ui.fieldHint}>edit it — the stored lead updates live</span>
        </span>
        <textarea
          className={`${ui.input} ${ui.textarea} ${ui.inputMono}`}
          rows={12}
          spellCheck={false}
          value={sample}
          onChange={(event) => setSample(event.target.value)}
          aria-label="Sample CI4 payload"
        />
      </label>
      <div>
        <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={() => setSample(SAMPLE_LEAD_PAYLOAD)}>
          Reset sample
        </button>
      </div>
      {result.ok ? (
        <div className={`${styles.result} ${styles.resultOk}`} role="status">
          <b>Lead as ingest would store it</b>
          <dl className={styles.detail}>
            {mappedRows(result.value).map((row) => (
              <div key={row.key} style={{ display: 'contents' }}>
                <dt className={ui.mono}>{row.key}</dt>
                <dd className={ui.mono}>{row.value}</dd>
              </div>
            ))}
          </dl>
          {result.ignored.length ? (
            <span className={ui.fieldError}>Ignored by ingest: {result.ignored.join(', ')}</span>
          ) : null}
        </div>
      ) : (
        <div className={`${styles.result} ${styles.resultBad}`} role="alert">
          <b>{result.code === 'JSON' ? 'Invalid JSON' : `422 · ${result.code}`}</b>
          <span>{result.error}</span>
        </div>
      )}
    </div>
  );
}
