'use client';

import { useActionState, useState, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/portal/links/links.module.css';
import { CopyButton } from '@/components/copy-button';
import { ShareLinkButton } from '@/components/portal-links-share';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';
import type { BuilderBase, GenerateLinkState } from '@/lib/affiliate-portal/links-view';
import { OPTIONAL_PARAMS, previewTrackingLink, trackingInputError, type OptionalParam } from '@/lib/tracking/tracking-link-view';

const EMPTY: Record<OptionalParam, string> = { sub1: '', sub2: '', sub3: '', sub4: '', sub5: '', source: '' };
const LABEL: Record<OptionalParam, string> = { sub1: 'Sub1', sub2: 'Sub2', sub3: 'Sub3', sub4: 'Sub4', sub5: 'Sub5', source: 'Source' };
const PLACEHOLDER: Record<OptionalParam, string> = { sub1: 'fb', sub2: 'spring', sub3: '', sub4: '', sub5: '', source: 'meta' };
const INITIAL: GenerateLinkState = { status: 'idle' };

function CreateButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending}>
      {pending ? 'Creating…' : 'Create link'}
    </button>
  );
}

/**
 * "Customize this link": adds sub IDs / a source to a campaign link. Posts campaign_id +
 * sub1–sub5 + source to the server action; affiliate_id, campaign_id and click_id are locked
 * by the server, which also picks the base URL. The preview uses the server's own builder.
 */
export function PortalLinkBuilder({
  campaignId,
  campaignName,
  base,
  action,
}: {
  campaignId: string;
  campaignName: string;
  /** Preview input derived from the campaign link; null hides the preview. */
  base: BuilderBase | null;
  action: (state: GenerateLinkState, formData: FormData) => Promise<GenerateLinkState>;
}) {
  const [state, formAction] = useActionState(action, INITIAL);
  const [subs, setSubs] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const set = OPTIONAL_PARAMS.filter((key) => subs[key].trim()).length;
  const preview = base ? previewTrackingLink({ ...base, ...subs }) : null;
  const idBase = `pl-${campaignId.slice(0, 8)}`;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    // Same shared builder the server uses; the locked values come from the campaign link.
    const problem = base ? trackingInputError(base) : null;
    if (problem) {
      event.preventDefault();
      setError(problem);
    }
  }

  return (
    <details className={styles.builder}>
      <summary className={`${ui.btn} ${ui.btnSm}`}>Customize</summary>
      <form action={formAction} onSubmit={onSubmit} onReset={keepControlledValues} className={styles.builderForm} aria-label={`Customize link for ${campaignName}`}>
        <div className={styles.builderHead}>
          <b>Customize this link</b>
          <span className={ui.sub}>Creates a new link with a new click_id</span>
        </div>
        <input type="hidden" name="campaign_id" value={campaignId} />
        <div className={styles.subs}>
          {OPTIONAL_PARAMS.map((key) => (
            <label key={key} className={ui.field} htmlFor={`${idBase}-${key}`}>
              {LABEL[key]}
              <input
                id={`${idBase}-${key}`}
                name={key}
                maxLength={200}
                spellCheck={false}
                autoComplete="off"
                value={subs[key]}
                onChange={(e) => {
                  setSubs((current) => ({ ...current, [key]: e.target.value }));
                  setError(null);
                }}
                placeholder={PLACEHOLDER[key] || key}
                className={`${ui.input} ${ui.inputMono}`}
              />
            </label>
          ))}
        </div>
        <p className={styles.locked}>
          <span className={ui.sub}>Locked by the platform:</span>
          <span className={ui.chip}>🔒 affiliate_id</span>
          <span className={ui.chip}>🔒 campaign_id</span>
          <span className={ui.chip}>🔒 click_id (new)</span>
        </p>
        {preview && preview.ok ? (
          <p className={styles.url} aria-label="Preview">
            {preview.base}
            {preview.parts.map((part, index) => (
              <span key={`${part.key}-${index}`}>
                {index === 0 ? '?' : '&'}
                <span className={part.locked ? styles.pvLocked : undefined}>{part.key}</span>=
                <span className={part.auto ? styles.pvAuto : undefined}>{part.value}</span>
              </span>
            ))}
            {preview.hash}
          </p>
        ) : null}
        {error ? (
          <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Fix before creating:</b>
            <span>{error}</span>
          </p>
        ) : null}
        {state.status === 'error' ? (
          <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Could not create link</b>
            <span>{state.error}</span>
          </p>
        ) : null}
        {state.status === 'ok' ? (
          <div className={`${ui.banner} ${ui.bannerOk} ${styles.created}`} role="status">
            <b>Link created</b>
            <span className={`${ui.mono} ${styles.urlText}`}>{state.link.url}</span>
            <span className={styles.actions}>
              <CopyButton value={state.link.url} label="Copy link" className={`${ui.btn} ${ui.btnSm}`} ariaLabel={`Copy new link ${state.link.click_id}`} />
              <ShareLinkButton url={state.link.url} title={campaignName} className={`${ui.btn} ${ui.btnSm}`} />
            </span>
          </div>
        ) : null}
        <div className={ui.formFoot}>
          <CreateButton />
          <button
            type="button"
            className={ui.btn}
            onClick={() => {
              setSubs(EMPTY);
              setError(null);
            }}
          >
            Clear
          </button>
          <span className={`${ui.note} ${ui.pushRight}`}>
            {set} of {OPTIONAL_PARAMS.length} set
          </span>
        </div>
      </form>
    </details>
  );
}
