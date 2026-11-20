'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * "Share": the native share sheet where the browser has one (phones), otherwise copies the
 * link. Renders the same label on server and client; the capability is checked on click.
 */
export function ShareLinkButton({
  url,
  title,
  label = 'Share',
  className,
}: {
  url: string;
  title: string;
  label?: string;
  className?: string;
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function share() {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setState('copied');
    } catch {
      setState('failed');
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 1500);
  }

  return (
    <button type="button" className={className} onClick={share} aria-label={`${label}: ${title}`}>
      <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : label}</span>
    </button>
  );
}
