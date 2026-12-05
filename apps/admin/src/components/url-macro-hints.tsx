'use client';

import { useState } from 'react';
import {
  APPROVED_ROTATOR_MACROS,
  CANONICAL_TRACKING_PARAMS,
} from '@affluxa/shared';

export type UrlMacroKind = 'rotator' | 'tracking';

type MacroChip = {
  label: string;
  value: string;
  note?: string;
};

const ROTATOR_NOTES: Partial<Record<(typeof APPROVED_ROTATOR_MACROS)[number], string>> =
  {
    affiliate_id: '9-digit partner code',
    campaign_id: '9-digit campaign code',
    rotator_id: '9-digit rotator code',
    affiliate_code: '9-digit partner code',
    campaign_code: '9-digit campaign code',
    rotator_code: '9-digit rotator code',
    destination_code: '9-digit destination code',
    landing_page_code: '9-digit landing page code',
    click_id: 'Generated click id',
    subid: 'Primary sub-id',
    subid1: 'Sub-id 1',
    subid2: 'Sub-id 2',
    subid3: 'Sub-id 3',
    source: 'Traffic source',
    destination_id: '9-digit destination code',
    landing_page_id: '9-digit landing page code',
    timestamp: 'Unix / ISO timestamp',
  };

const TRACKING_NOTES: Partial<
  Record<(typeof CANONICAL_TRACKING_PARAMS)[number], string>
> = {
  affiliate_id: 'Locked server-side',
  campaign_id: 'Locked server-side',
  click_id: 'Auto-generated if omitted',
  sub1: 'Optional sub-id',
  sub2: 'Optional sub-id',
  sub3: 'Optional sub-id',
  sub4: 'Optional sub-id',
  sub5: 'Optional sub-id',
  source: 'Optional traffic source',
};

function chipsFor(kind: UrlMacroKind): MacroChip[] {
  if (kind === 'rotator') {
    return APPROVED_ROTATOR_MACROS.map((name) => ({
      label: `{${name}}`,
      value: `{${name}}`,
      note: ROTATOR_NOTES[name],
    }));
  }
  return CANONICAL_TRACKING_PARAMS.map((name) => ({
    label: name,
    value: `{${name}}`,
    note: TRACKING_NOTES[name],
  }));
}

/**
 * Copyable macro / param chips for URL fields (tracking base URL or destination URL).
 * Click copies the token and optionally inserts it into the named input.
 */
export function UrlMacroHints({
  kind,
  targetInputName,
  title,
}: {
  kind: UrlMacroKind;
  /** When set, clicking a chip also inserts the token into that form input. */
  targetInputName?: string;
  title?: string;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const chips = chipsFor(kind);
  const heading =
    title ??
    (kind === 'rotator'
      ? 'Destination macros (copy / insert)'
      : 'Tracking params (copy / insert)');

  async function handleChip(chip: MacroChip) {
    try {
      await navigator.clipboard.writeText(chip.value);
    } catch {
      // Clipboard may be blocked; still try to insert into the field.
    }

    if (targetInputName) {
      const input = document.querySelector<HTMLInputElement>(
        `input[name="${targetInputName}"]`,
      );
      if (input) {
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? input.value.length;
        const next =
          input.value.slice(0, start) + chip.value + input.value.slice(end);
        input.value = next;
        const caret = start + chip.value.length;
        input.focus();
        input.setSelectionRange(caret, caret);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }

    setCopied(chip.value);
    window.setTimeout(() => {
      setCopied((current) => (current === chip.value ? null : current));
    }, 1500);
  }

  return (
    <div
      style={{
        display: 'grid',
        gap: '0.5rem',
        padding: '0.75rem',
        border: '1px solid var(--affluxa-color-border)',
        borderRadius: 'var(--affluxa-radius)',
        background: 'color-mix(in srgb, var(--affluxa-color-bg) 88%, var(--affluxa-color-primary) 12%)',
      }}
    >
      <div style={{ display: 'grid', gap: '0.2rem' }}>
        <strong style={{ fontSize: '0.9rem' }}>{heading}</strong>
        <span style={{ fontSize: '0.8rem', color: 'var(--affluxa-color-muted)' }}>
          {kind === 'rotator'
            ? 'Click a macro to copy it and append it into the destination URL field.'
            : 'Click a param to copy `{name}` and append it into the base URL (Affluxa also auto-appends locked identity params).'}
        </span>
      </div>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.4rem',
        }}
      >
        {chips.map((chip) => {
          const isCopied = copied === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              title={chip.note ? `${chip.note} — click to copy` : 'Click to copy'}
              onClick={() => void handleChip(chip)}
              style={{
                font: 'inherit',
                fontSize: '0.8rem',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                padding: '0.3rem 0.55rem',
                borderRadius: '0.35rem',
                border: '1px solid var(--affluxa-color-border)',
                background: isCopied
                  ? 'var(--affluxa-color-primary)'
                  : 'var(--affluxa-color-bg)',
                color: isCopied ? '#fff' : 'var(--affluxa-color-ink)',
                cursor: 'pointer',
              }}
            >
              {isCopied ? 'Copied' : chip.label}
            </button>
          );
        })}
      </div>
      {copied ? (
        <span
          role="status"
          aria-live="polite"
          style={{ fontSize: '0.75rem', color: 'var(--affluxa-color-muted)' }}
        >
          Copied <code>{copied}</code>
          {targetInputName ? ' and inserted into the URL field' : ''}.
        </span>
      ) : null}
    </div>
  );
}
