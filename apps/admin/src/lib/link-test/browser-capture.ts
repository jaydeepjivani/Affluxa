/** Pages the public /r route serves so a browser test can see the partner redirect. */

export const LINK_TEST_COOKIE = 'affluxa_link_test';
export const LINK_TEST_MESSAGE = 'affluxa-link-test';

/** A hostname the browser can open. Placeholders such as your_vercel_domain are dropped. */
export function linkTestHostName(value: string | null | undefined): string {
  const host = String(value ?? '')
    .split(',')[0]
    ?.trim()
    .toLowerCase()
    .replace(/\.$/, '')
    .replace(/:\d+$/, '') ?? '';
  if (host === 'localhost' || host === '127.0.0.1') return host;
  if (!host.includes('.') || host.includes('_') || !/^[a-z0-9.-]+$/.test(host)) return '';
  return host;
}

/** Current website first, then other real tracking hosts. */
export function linkTestArmHosts(configured: readonly string[], current: string): string[] {
  const names: string[] = [];
  const add = (value: string) => {
    const host = linkTestHostName(value);
    if (host && !names.includes(host)) names.push(host);
  };
  add(current);
  for (const host of configured) add(host);
  return names;
}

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
  const openerOrigin = JSON.stringify(origin);
  // Repeat the ping. The admin listener can attach after this document runs, and a
  // mismatched target origin would otherwise leave the window on this page.
  return `<script>(function(){var msg=${message};try{var n=new URLSearchParams(location.search).get('n');if(n)msg.n=n;}catch(e){}function send(){try{if(window.opener&&!window.opener.closed){window.opener.postMessage(msg,'*');window.opener.postMessage(msg,${openerOrigin});}}catch(e){}}try{var channel=new BroadcastChannel('${LINK_TEST_MESSAGE}');channel.postMessage(msg);}catch(e){}send();setInterval(send,400);})();</script>`;
}

/** Sets the short-lived test cookie. The admin window then sends the browser to the partner link. */
export function linkTestArmHtml(origin: string): string {
  return page(`<p>Preparing the partner click…</p>${notify('armed', origin)}`);
}

/** Shows the Affluxa URL their tracker redirected to, without counting a click. */
export function linkTestCaptureHtml(url: string, origin: string): string {
  return page(`<p>Their click reached Affluxa. You can close this window.</p>${notify('captured', origin, url)}`);
}
