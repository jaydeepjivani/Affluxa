'use client';

import { useEffect, useRef, useState } from 'react';

/** Copies `value` (or what `value()` returns at click time) and shows "Copied" briefly. */
export function CopyButton({
  value,
  label = 'Copy',
  className,
  ariaLabel,
}: {
  value: string | (() => string);
  label?: string;
  className?: string;
  ariaLabel?: string;
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy(event: React.MouseEvent) {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(typeof value === 'function' ? value() : value);
      setState('copied');
    } catch {
      setState('failed');
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 1500);
  }

  return (
    <button type="button" className={className} onClick={copy} aria-label={ariaLabel} data-copied={state === 'copied'}>
      <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : label}</span>
    </button>
  );
}
