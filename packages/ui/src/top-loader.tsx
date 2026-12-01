'use client';

import { useEffect, useState } from 'react';

const QUIET_MS = 400;
const ARM_MS = 12000;
const GIVE_UP_MS = 20000;

/**
 * Processing bar fixed to the top of every page.
 *
 * A link, a submit, or the browser back button shows it immediately. A button
 * shows it once that click starts a request. It stays up while a response
 * body is still being read and, for a navigation, until Next has committed
 * the new page — that commit is the history write in useInsertionEffect,
 * which runs only after the new tree is in the document. The bar then waits
 * until the document stops changing and a frame has been painted.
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
    let pendingNav = false;
    let visible = false;
    let gestureUntil = 0;
    let quietTimer = 0;
    let giveUpTimer = 0;

    const shown = (value: boolean) => {
      if (mine !== generation) return;
      visible = value;
      setActive(value);
    };

    const finish = () => {
      window.clearTimeout(quietTimer);
      window.clearTimeout(giveUpTimer);
      pendingNav = false;
      gestureUntil = 0;
      fetches = 0;
      shown(false);
    };

    const hold = () => {
      shown(true);
      window.clearTimeout(giveUpTimer);
      giveUpTimer = window.setTimeout(finish, GIVE_UP_MS);
    };

    const tryFinish = () => {
      if (!visible || fetches > 0 || pendingNav) return;
      window.clearTimeout(quietTimer);
      quietTimer = window.setTimeout(() => {
        if (!visible || fetches > 0 || pendingNav) return;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (!visible || fetches > 0 || pendingNav) return;
            finish();
          });
        });
      }, QUIET_MS);
    };

    const arm = (navigation: boolean) => {
      if (navigation) pendingNav = true;
      gestureUntil = Date.now() + ARM_MS;
      hold();
    };

    const releaseFetch = () => {
      if (mine !== generation) return;
      fetches = Math.max(0, fetches - 1);
      tryFinish();
    };

    const watchBody = (response: Response) => {
      if (!response.body) {
        releaseFetch();
        return;
      }
      let settled = false;
      const once = () => {
        if (settled) return;
        settled = true;
        releaseFetch();
      };
      const read = response.body.getReader.bind(response.body);
      response.body.getReader = ((...args: unknown[]) => {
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
      const request = Date.now() < gestureUntil ? headerRequest(input, init) : null;
      const url = request ? new URL(request.url, location.href) : null;
      const tracked =
        request !== null &&
        url !== null &&
        url.origin === location.origin &&
        !url.pathname.startsWith('/_next/static') &&
        !url.pathname.startsWith('/_next/image') &&
        !request.headers.get('next-router-prefetch') &&
        !request.headers.get('next-router-segment-prefetch') &&
        !request.headers.get('next-hmr-refresh') &&
        request.headers.get('purpose') !== 'prefetch';
      if (!tracked || mine !== generation) return originalFetch(input, init);
      gestureUntil = Date.now() + ARM_MS;
      window.clearTimeout(quietTimer);
      if (request.headers.get('rsc') === '1' || request.headers.has('next-action')) {
        pendingNav = true;
        hold();
        return originalFetch(input, init);
      }
      fetches += 1;
      hold();
      try {
        const response = await originalFetch(input, init);
        watchBody(response);
        return response;
      } catch (error) {
        releaseFetch();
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
      } else if (type === 'button') {
        gestureUntil = Date.now() + ARM_MS;
      }
    };

    const onSubmit = (event: Event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || event.defaultPrevented) return;
      arm(form.method.toLowerCase() === 'get');
    };

    const noteCommit = () => {
      if (!pendingNav) return;
      pendingNav = false;
      tryFinish();
    };

    const observer = new MutationObserver((records) => {
      if (!visible || fetches > 0 || pendingNav) return;
      const outside = records.some((record) => {
        const node = record.target instanceof Element ? record.target : record.target.parentElement;
        return !node?.closest('.afx-toploader');
      });
      if (outside) tryFinish();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });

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
      observer.disconnect();
      window.clearTimeout(quietTimer);
      window.clearTimeout(giveUpTimer);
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
