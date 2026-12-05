'use client';

import { useEffect, useState } from 'react';
import {
  ARM_CANCEL_MS,
  FOLLOW_MS,
  GESTURE_MS,
  GIVE_UP_MS,
  QUIET_MS,
  shouldTrackFetch,
} from './top-loader-policy';

/**
 * Processing bar fixed to the top of every page.
 *
 * A link, a submit, or the browser back button shows it immediately. A button
 * shows it once that click starts a request. The bar stays up while that
 * request's body is still being read, then leaves after a short quiet period.
 * Later RSC calls in the same gesture are Next.js full prefetches (they omit
 * the prefetch header) and do not keep the bar up.
 */
export function TopLoader() {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const originalFetch = window.fetch.bind(window);
    const originalPush = history.pushState.bind(history);
    const originalReplace = history.replaceState.bind(history);
    let generation = 0;
    const mine = generation;
    let fetches = 0;
    let userFetches = 0;
    let eventTurn = false;
    let gestureUntil = 0;
    let followUntil = 0;
    let expectNavigation = false;
    let seenNavigation = false;
    let navigationCommitted = false;
    let visible = false;
    let armTimer = 0;
    let quietTimer = 0;
    let giveUpTimer = 0;
    let eventTimer = 0;

    const shown = (value: boolean) => {
      if (mine !== generation) return;
      visible = value;
      setActive(value);
    };

    const finish = () => {
      window.clearTimeout(armTimer);
      window.clearTimeout(quietTimer);
      window.clearTimeout(giveUpTimer);
      fetches = 0;
      userFetches = 0;
      gestureUntil = 0;
      followUntil = 0;
      expectNavigation = false;
      seenNavigation = false;
      navigationCommitted = false;
      shown(false);
    };

    const hold = () => {
      shown(true);
      window.clearTimeout(giveUpTimer);
      giveUpTimer = window.setTimeout(() => {
        if (fetches > 0) {
          hold();
          return;
        }
        finish();
      }, GIVE_UP_MS);
    };

    const scheduleQuiet = () => {
      if (!visible || fetches > 0) return;
      window.clearTimeout(quietTimer);
      quietTimer = window.setTimeout(() => {
        if (!visible || fetches > 0) return;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (!visible || fetches > 0) return;
            finish();
          });
        });
      }, QUIET_MS);
    };

    const beginTurn = () => {
      eventTurn = true;
      gestureUntil = Date.now() + GESTURE_MS;
      window.clearTimeout(eventTimer);
      eventTimer = window.setTimeout(() => {
        eventTurn = false;
      }, 0);
    };

    const arm = (navigation: boolean) => {
      beginTurn();
      if (navigation) {
        expectNavigation = true;
        seenNavigation = false;
        navigationCommitted = false;
      }
      hold();
      window.clearTimeout(armTimer);
      armTimer = window.setTimeout(() => {
        if (fetches === 0) finish();
      }, ARM_CANCEL_MS);
    };

    const release = (userFetch: boolean) => {
      if (mine !== generation) return;
      fetches = Math.max(0, fetches - 1);
      if (userFetch) userFetches = Math.max(0, userFetches - 1);
      if (userFetch && fetches === 0) followUntil = Date.now() + FOLLOW_MS;
      scheduleQuiet();
    };

    const watchBody = (response: Response, userFetch: boolean) => {
      let settled = false;
      const once = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(unreadTimer);
        release(userFetch);
      };
      const unreadTimer = window.setTimeout(once, 0);
      if (!response.body) {
        once();
        return;
      }
      const read = response.body.getReader.bind(response.body);
      response.body.getReader = ((...args: unknown[]) => {
        window.clearTimeout(unreadTimer);
        const reader = read(...(args as []));
        const originalRead = reader.read.bind(reader);
        reader.read = async () => {
          try {
            const chunk = await originalRead();
            if (chunk.done) once();
            return chunk;
          } catch (error) {
            once();
            throw error;
          }
        };
        return reader;
      }) as typeof response.body.getReader;
      (['arrayBuffer', 'blob', 'formData', 'json', 'text'] as const).forEach((method) => {
        const original = response[method].bind(response);
        const wrapped = response as Response & Record<(typeof method), () => Promise<unknown>>;
        wrapped[method] = async () => {
          window.clearTimeout(unreadTimer);
          try {
            return await original();
          } finally {
            once();
          }
        };
      });
    };

    const headerRequest = (input: RequestInfo | URL, init?: RequestInit) => {
      try {
        return input instanceof Request && !init ? input : new Request(input, init);
      } catch {
        return null;
      }
    };

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const interested = eventTurn || userFetches > 0 || Date.now() < gestureUntil || Date.now() < followUntil;
      if (!interested || mine !== generation) return originalFetch(input, init);
      const request = headerRequest(input, init);
      const url = request ? new URL(request.url, location.href) : null;
      const headers = request?.headers;
      const track =
        request !== null &&
        url !== null &&
        headers !== undefined &&
        shouldTrackFetch({
          sameOrigin: url.origin === location.origin,
          staticAsset: url.pathname.startsWith('/_next/static') || url.pathname.startsWith('/_next/image'),
          prefetch:
            headers.has('next-router-prefetch') ||
            headers.has('next-router-segment-prefetch') ||
            headers.get('purpose') === 'prefetch' ||
            headers.has('next-hmr-refresh'),
          rsc: headers.get('rsc') === '1',
          action: headers.has('next-action'),
          eventTurn,
          gestureOpen: Date.now() < gestureUntil,
          followUp: Date.now() < followUntil,
          expectNavigation,
          seenNavigation,
          navigationCommitted,
          userFetchInFlight: userFetches > 0,
        });
      if (!track || !request) return originalFetch(input, init);
      const userFetch = headers?.get('rsc') !== '1' && !headers?.has('next-action');
      if (!userFetch) seenNavigation = true;
      fetches += 1;
      if (userFetch) userFetches += 1;
      window.clearTimeout(armTimer);
      window.clearTimeout(quietTimer);
      hold();
      try {
        const response = await originalFetch(input, init);
        watchBody(response, userFetch);
        return response;
      } catch (error) {
        release(userFetch);
        throw error;
      }
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target || target.closest('[data-afx-chrome]')) return;
      const link = target.closest('a[href]');
      if (link instanceof HTMLAnchorElement) {
        if (link.target === '_blank' || link.hasAttribute('download') || link.href.startsWith('mailto:') || link.href.startsWith('tel:')) return;
        const url = new URL(link.href, location.href);
        if (url.origin !== location.origin) return;
        if (url.pathname === location.pathname && url.search === location.search) return;
        arm(true);
        return;
      }
      const control = target.closest('button, input[type="submit"]');
      if (!(control instanceof HTMLButtonElement || control instanceof HTMLInputElement) || control.disabled) return;
      const type = (control.getAttribute('type') || 'submit').toLowerCase();
      if (type === 'submit') {
        const form = control.form ?? target.closest('form');
        const method = (form instanceof HTMLFormElement ? form.method : 'get').toLowerCase();
        arm(method === 'get');
        return;
      }
      if (type === 'button') beginTurn();
    };

    const onSubmit = (event: Event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || event.defaultPrevented) return;
      arm(form.method.toLowerCase() === 'get');
    };

    const noteCommit = () => {
      if (!visible || !seenNavigation) return;
      navigationCommitted = true;
      scheduleQuiet();
    };

    const onPop = () => arm(true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('submit', onSubmit, true);
    window.addEventListener('popstate', onPop);
    history.pushState = (...args) => {
      originalPush(...args);
      noteCommit();
    };
    history.replaceState = (...args) => {
      originalReplace(...args);
      noteCommit();
    };

    return () => {
      generation += 1;
      window.clearTimeout(armTimer);
      window.clearTimeout(quietTimer);
      window.clearTimeout(giveUpTimer);
      window.clearTimeout(eventTimer);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('submit', onSubmit, true);
      window.removeEventListener('popstate', onPop);
      window.fetch = originalFetch;
      history.pushState = originalPush;
      history.replaceState = originalReplace;
    };
  }, []);

  return (
    <div className={active ? 'afx-toploader is-active' : 'afx-toploader'} role="status" aria-live="polite">
      <div className="afx-toploader-track">
        <span className="afx-toploader-bar" />
      </div>
      {active ? <p className="afx-toploader-pill">Processing</p> : null}
    </div>
  );
}
