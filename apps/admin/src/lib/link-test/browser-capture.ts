/** Pages the public /r route serves so a browser test can see the partner redirect. */

export const LINK_TEST_COOKIE = 'affluxa_link_test';
export const LINK_TEST_MESSAGE = 'affluxa-link-test';

export function linkTestCookieValue(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    const splitAt = trimmed.indexOf('=');
    if (splitAt <= 0) continue;
    if (trimmed.slice(0, splitAt) !== LINK_TEST_COOKIE) continue;
    const value = trimmed.slice(splitAt + 1);
    return value.length > 0 ? value : null;
  }
  return null;
}

export function linkTestSetCookie(token: string, secure: boolean): string {
  const secureFlag = secure ? '; Secure' : '';
  return `${LINK_TEST_COOKIE}=${token}; Path=/; Max-Age=90; SameSite=Lax; HttpOnly${secureFlag}`;
}

export function linkTestClearCookie(secure: boolean): string {
  const secureFlag = secure ? '; Secure' : '';
  return `${LINK_TEST_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly${secureFlag}`;
}

function page(body: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Affluxa link test</title></head><body>${body}</body></html>`;
}

function notify(kind: 'armed' | 'captured', origin: string, url?: string): string {
  const message = JSON.stringify(url ? { source: LINK_TEST_MESSAGE, kind, url } : { source: LINK_TEST_MESSAGE, kind });
  return `<script>if (window.opener) window.opener.postMessage(${message}, ${JSON.stringify(origin)});</script>`;
}

/** Sets the short-lived test cookie. The admin window then sends the browser to the partner link. */
export function linkTestArmHtml(origin: string): string {
  return page(`<p>Preparing the partner click…</p>${notify('armed', origin)}`);
}

/** Shows the Affluxa URL their tracker redirected to, without counting a click. */
export function linkTestCaptureHtml(url: string, origin: string): string {
  return page(`<p>Their click reached Affluxa. You can close this window.</p>${notify('captured', origin, url)}`);
}
