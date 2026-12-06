'use client';

import { useState } from 'react';
import { INTEGRATION_TIMESTAMP_SKEW_SECONDS } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/integrations/integrations.module.css';
import { CopyButton } from '@/components/copy-button';
import { signingString } from '@/lib/integration/integration-view';

/** Hex HMAC-SHA256 via Web Crypto (browser only). */
async function hmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Compute X-Signature in the browser to compare with CI4. The secret never leaves the page:
 * it is not stored, posted or logged.
 */
export function IntegrationSignatureTester() {
  const [secret, setSecret] = useState('');
  const [timestamp, setTimestamp] = useState('');
  const [requestId, setRequestId] = useState('outbox_evt_ci4_lead_1001_created_0');
  const [body, setBody] = useState('');
  const [result, setResult] = useState<{ input: string; signature: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [skew, setSkew] = useState<string | null>(null);

  const message = signingString(timestamp, requestId, body);
  const shown = result && result.input === `${secret}\u0000${message}` ? result.signature : null;
  const preview = message.length > 120 ? `${message.slice(0, 120)}…` : message;

  function checkSkew(value: string) {
    const ts = Number(value);
    if (!value || !Number.isFinite(ts)) {
      setSkew(null);
      return;
    }
    const delta = Math.round(ts - Date.now() / 1000);
    setSkew(Math.abs(delta) > INTEGRATION_TIMESTAMP_SKEW_SECONDS ? `${Math.abs(delta)} s ${delta < 0 ? 'behind' : 'ahead of'} now — the server would refuse it (±${INTEGRATION_TIMESTAMP_SKEW_SECONDS} s).` : null);
  }

  async function run() {
    setError(null);
    if (!secret) return setError('Enter the integration secret.');
    if (!/^\d+$/.test(timestamp)) return setError('X-Request-Timestamp must be Unix epoch seconds.');
    if (!requestId.trim()) return setError('X-Request-Id is required.');
    if (typeof crypto === 'undefined' || !crypto.subtle) return setError('This browser cannot compute HMAC here (needs a secure context).');
    try {
      const signature = await hmacHex(secret, message);
      setResult({ input: `${secret}\u0000${message}`, signature });
    } catch {
      setError('Could not compute the signature.');
    }
  }

  return (
    <div className={ui.col} style={{ gap: 12 }}>
      <div className={ui.grid2}>
        <label className={`${ui.field} ${ui.span2}`}>
          Integration secret
          <input
            type="password"
            autoComplete="off"
            className={`${ui.input} ${ui.inputMono}`}
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
            placeholder="affluxa_sk_…"
          />
        </label>
        <label className={ui.field}>
          <span className={ui.fieldLabel}>
            X-Request-Timestamp
            <button
              type="button"
              className={styles.linkBtn}
              onClick={() => {
                const now = String(Math.floor(Date.now() / 1000));
                setTimestamp(now);
                checkSkew(now);
              }}
            >
              Now
            </button>
          </span>
          <input
            className={`${ui.input} ${ui.inputMono}`}
            inputMode="numeric"
            value={timestamp}
            onChange={(event) => {
              setTimestamp(event.target.value);
              checkSkew(event.target.value);
            }}
            placeholder="1732012800"
          />
          {skew ? (
            <span className={styles.warn} role="status">
              {skew}
            </span>
          ) : null}
        </label>
        <label className={ui.field}>
          X-Request-Id
          <input className={`${ui.input} ${ui.inputMono}`} value={requestId} onChange={(event) => setRequestId(event.target.value)} />
        </label>
        <label className={`${ui.field} ${ui.span2}`}>
          <span className={ui.fieldLabel}>
            Raw body<span className={ui.fieldHint}>sign the exact bytes you send; empty for GET</span>
          </span>
          <textarea
            rows={5}
            spellCheck={false}
            className={`${ui.input} ${ui.textarea} ${ui.inputMono}`}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
        </label>
      </div>
      <div className={ui.field}>
        Signing string
        <code className={styles.formula}>{preview}</code>
      </div>
      {error ? (
        <span className={ui.fieldError} role="alert">
          {error}
        </span>
      ) : null}
      <div>
        <button type="button" className={ui.btnPrimary} onClick={run}>
          Compute signature
        </button>
      </div>
      {shown ? (
        <div className={ui.field}>
          X-Signature · hex
          <div className={styles.sigOut}>
            <code>{shown}</code>
            <CopyButton value={shown} className={`${ui.btn} ${ui.btnSm}`} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export type PayloadField = { path: string; type: string; required: boolean; notes: string };

/** POST /leads payload fields with an All / Required filter. */
export function IntegrationPayloadFields({ fields }: { fields: PayloadField[] }) {
  const [requiredOnly, setRequiredOnly] = useState(false);
  const shown = requiredOnly ? fields.filter((f) => f.required) : fields;
  return (
    <>
      <div className={ui.tabs} role="tablist" aria-label="Show fields">
        {[
          { value: false, label: 'All', count: fields.length },
          { value: true, label: 'Required', count: fields.filter((f) => f.required).length },
        ].map((tab) => (
          <button
            key={tab.label}
            type="button"
            role="tab"
            aria-selected={requiredOnly === tab.value}
            className={`${ui.tab} ${styles.sectionTabs}`}
            onClick={() => setRequiredOnly(tab.value)}
          >
            {tab.label}
            <span className={ui.tabCount}>{tab.count}</span>
          </button>
        ))}
      </div>
      <ul className={styles.rows} aria-label="Lead sync payload fields">
        {shown.map((field) => (
          <li key={field.path} className={styles.row} style={{ gridTemplateColumns: 'minmax(0, 200px) minmax(0, 1fr)' }}>
            <span className={styles.cellStack}>
              <code>{field.path}</code>
              <span className={ui.sub}>
                {field.type} · {field.required ? 'Required' : 'Optional'}
              </span>
            </span>
            <span className={ui.sub}>
              {field.type === 'enum' ? (
                <span className={ui.chips}>
                  {field.notes.split('|').map((value) => (
                    <span key={value} className={ui.chip}>
                      {value.trim()}
                    </span>
                  ))}
                </span>
              ) : (
                field.notes
              )}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Example bodies / code with a switcher and copy button. */
export function IntegrationExamples({
  examples,
  label = 'Example',
}: {
  examples: { id: string; label: string; note: string; code: string }[];
  label?: string;
}) {
  const [active, setActive] = useState(examples[0]?.id);
  const current = examples.find((e) => e.id === active) ?? examples[0];
  if (!current) return null;
  return (
    <>
      <div className={styles.preHead}>
        <div className={ui.tabs} role="tablist" aria-label={label}>
          {examples.map((example) => (
            <button
              key={example.id}
              type="button"
              role="tab"
              aria-selected={example.id === current.id}
              className={`${ui.tab} ${styles.sectionTabs}`}
              onClick={() => setActive(example.id)}
            >
              {example.label}
            </button>
          ))}
        </div>
        <CopyButton value={current.code} className={`${ui.btn} ${ui.btnSm}`} />
      </div>
      {examples.map((example) => (
        <div key={example.id} hidden={example.id !== current.id} className={`${ui.col} ${styles.panel}`} style={{ gap: 10 }}>
          <p className={ui.note}>{example.note}</p>
          <pre className={styles.pre} tabIndex={0}>
            {example.code}
          </pre>
        </div>
      ))}
    </>
  );
}
