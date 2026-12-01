'use client';
import { SearchSelect } from '@affluxa/ui';

import { useState } from 'react';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/campaign-parameters/campaign-parameters.module.css';
import { buildPreview, SAMPLE_CLICK, type PreviewMapping } from '@/lib/campaign-parameters/parameter-view';

/** Shows the query string a sample click would get on a chosen landing page. */
export function ParameterUrlPreview({
  mappings,
  landingPages,
}: {
  mappings: PreviewMapping[];
  landingPages: Array<{ id: string; label: string; destination_url: string }>;
}) {
  const [pageId, setPageId] = useState(landingPages[0]?.id ?? '');
  const page = landingPages.find((item) => item.id === pageId) ?? null;
  const preview = buildPreview(page?.destination_url ?? 'https://landing.example.com/', page?.id ?? null, mappings);

  return (
    <section className={ui.card} aria-labelledby="map-preview">
      <div className={ui.cardHead}>
        <h2 className={ui.cardTitle} id="map-preview">
          Outbound URL preview
        </h2>
        {landingPages.length ? (
          <label className={styles.inlineSelect}>
            <span>Page</span>
            <SearchSelect value={pageId} onChange={(event) => setPageId(event.target.value)}>
              {landingPages.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </SearchSelect>
          </label>
        ) : (
          <span className={ui.cardNote}>No landing pages yet · example URL</span>
        )}
      </div>
      <p className={styles.url}>
        <span className={styles.urlBase}>{preview.base}</span>
        {preview.parts.map((part, index) => (
          <span key={`${part.key}-${index}`}>
            <span className={styles.urlSep}>{index === 0 && !preview.base.includes('?') ? '?' : '&'}</span>
            <span className={styles.urlKey}>{part.key}</span>=<span className={styles.urlValue}>{part.value}</span>
          </span>
        ))}
      </p>
      <p className={ui.note}>
        Sample click:{' '}
        {Object.entries(SAMPLE_CLICK).map(([key, value]) => (
          <span key={key} className={`${ui.chip} ${styles.sampleChip}`}>
            {key}={value}
          </span>
        ))}
      </p>
      {preview.warnings.map((warning) => (
        <p key={warning} className={styles.warn}>
          {warning}
        </p>
      ))}
    </section>
  );
}
