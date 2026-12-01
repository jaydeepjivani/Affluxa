'use client';

import { useEffect, useRef, useState } from 'react';

/** Copies `value` (or what `value()` returns at click time) and shows "Copied" briefly. */
export function CopyButton({
  value,
  label = 'Copy',
  className,
  ariaLabel,
  withOrigin = false,
  icon = false,
}: {
  value: string | (() => string);
  /** Prefix the page origin at click time (lets server components pass a plain path). */
  withOrigin?: boolean;
  label?: string;
  className?: string;
  ariaLabel?: string;
  /** Clipboard glyph before the label. */
  icon?: boolean;
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy(event: React.MouseEvent) {
    event.stopPropagation();
    try {
      const text = typeof value === 'function' ? value() : value;
      await navigator.clipboard.writeText(withOrigin ? `${window.location.origin}${text}` : text);
      setState('copied');
    } catch {
      setState('failed');
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 1500);
  }

  return (
    <button type="button" className={className} onClick={copy} aria-label={ariaLabel} data-copied={state === 'copied'}>
      {icon && state === 'idle' ? (
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="9" y="9" width="13" height="13" rx="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      ) : null}
      <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : label}</span>
    </button>
  );
}
