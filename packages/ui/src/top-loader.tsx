'use client';

import { useEffect, useState } from 'react';

const MIN_VISIBLE_MS = 420;

function shouldTrack(input: RequestInfo | URL, init?: RequestInit): boolean {
  const url =
    typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.includes('/_next/static') || url.includes('/_next/image')) return false;
  const headers = new Headers(
    init?.headers ?? (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined),
  );
  if (headers.get('Next-Router-Prefetch') || headers.get('next-router-prefetch')) return false;
  const purpose = headers.get('purpose') || headers.get('sec-purpose');
  if (purpose === 'prefetch') return false;
  return true;
}

/**
 * Fixed processing bar at the top of every page. It runs from a click on a
 * link, button, or form submit, and stays up while the fetch those actions
 * started is still in flight — including server renders — then hides once
 * the next paint has the result.
 */
export function TopLoader() {
  const [active, setActive] = useState(false);

  useEffect(() => {
    let fetches = 0;
    let generation = 0;
    let shownAt = 0;
    let gestureUntil = 0;
    let releaseTimer = 0;
    let safetyTimer = 0;

    function hold() {
      if (!shownAt) shownAt = Date.now();
      setActive(true);
      window.clearTimeout(safetyTimer);
      safetyTimer = window.setTimeout(() => {
        generation += 1;
        fetches = 0;
        shownAt = 0;
        setActive(false);
      }, 15000);
    }

    function scheduleRelease(delay = 160) {
      window.clearTimeout(releaseTimer);
      releaseTimer = window.setTimeout(() => {
        if (fetches > 0) return;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const wait = Math.max(0, MIN_VISIBLE_MS - (Date.now() - shownAt));
            releaseTimer = window.setTimeout(() => {
              if (fetches > 0) return;
              shownAt = 0;
              setActive(false);
              window.clearTimeout(safetyTimer);
            }, wait);
          });
        });
      }, delay);
    }

    function noteGesture() {
      gestureUntil = Date.now() + 1600;
      hold();
      scheduleRelease(700);
    }

    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-afx-chrome]')) return;
      const anchor = target.closest('a');
      if (anchor) {
        const href = anchor.getAttribute('href');
        if (!href || href.startsWith('#') || anchor.getAttribute('target') === '_blank' || anchor.hasAttribute('download')) {
          return;
        }
        let url: URL;
        try {
          url = new URL(href, window.location.href);
        } catch {
          return;
        }
        if (url.origin !== window.location.origin) return;
        noteGesture();
        return;
      }
      const control = target.closest('button, input[type="submit"], input[type="button"]');
      if (control instanceof HTMLButtonElement || control instanceof HTMLInputElement) {
        if (control.disabled) return;
        const kind = control instanceof HTMLButtonElement ? control.type : control.type;
        // Submit buttons navigate or post. Plain buttons only keep the bar up
        // when they actually start a request, so toggles don't flash it.
        if (kind === 'submit' || kind === '') noteGesture();
        else gestureUntil = Date.now() + 1600;
      }
    }

    function onSubmit(event: Event) {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (form.closest('[data-afx-chrome]')) return;
      noteGesture();
    }

    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const track = shouldTrack(input, init) && Date.now() < gestureUntil;
      if (!track) return originalFetch(input, init);
      const gen = generation;
      gestureUntil = Date.now() + 1600;
      fetches += 1;
      hold();
      window.clearTimeout(releaseTimer);
      try {
        return await originalFetch(input, init);
      } finally {
        if (gen === generation) {
          fetches = Math.max(0, fetches - 1);
          scheduleRelease(180);
        }
      }
    };

    const originalPush = history.pushState.bind(history);
    const originalReplace = history.replaceState.bind(history);
    function wrapHistory(original: History['pushState']): History['pushState'] {
      return (...args) => {
        const result = original(...args);
        if (Date.now() < gestureUntil || fetches > 0) scheduleRelease(80);
        return result;
      };
    }
    history.pushState = wrapHistory(originalPush);
    history.replaceState = wrapHistory(originalReplace);

    document.addEventListener('click', onClick, true);
    document.addEventListener('submit', onSubmit, true);
    window.addEventListener('popstate', noteGesture);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('submit', onSubmit, true);
      window.removeEventListener('popstate', noteGesture);
      window.fetch = originalFetch;
      history.pushState = originalPush;
      history.replaceState = originalReplace;
      window.clearTimeout(releaseTimer);
      window.clearTimeout(safetyTimer);
    };
  }, []);

  return (
    <div className={active ? 'afx-toploader is-active' : 'afx-toploader'} aria-hidden={active ? undefined : true}>
      <div className="afx-toploader-track">
        <span className="afx-toploader-bar" />
      </div>
      <p className="afx-toploader-pill" role="status" aria-live="polite">
        {active ? 'Processing' : ''}
      </p>
    </div>
  );
}
