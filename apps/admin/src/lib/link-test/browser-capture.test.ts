import { describe, expect, it } from 'vitest';
import {
  linkTestArmHtml,
  linkTestCaptureHtml,
  linkTestClearCookie,
  linkTestCookieValue,
  linkTestSetCookie,
  LINK_TEST_COOKIE,
  LINK_TEST_MESSAGE,
} from './browser-capture';
import { issueLinkTestToken, readLinkTestToken } from './link-test-token';

describe('browser link-test capture', () => {
  it('reads the test cookie value', () => {
    expect(linkTestCookieValue(null)).toBeNull();
    expect(linkTestCookieValue('other=1')).toBeNull();
    expect(linkTestCookieValue(`${LINK_TEST_COOKIE}=`)).toBeNull();
    expect(linkTestCookieValue(`${LINK_TEST_COOKIE}=abc.def`)).toBe('abc.def');
    expect(linkTestCookieValue(`theme=dark; ${LINK_TEST_COOKIE}=abc.def`)).toBe('abc.def');
  });

  it('arms and captures only for the admin origin', () => {
    expect(linkTestSetCookie('abc.def', true)).toContain('Max-Age=90');
    expect(linkTestSetCookie('abc.def', true)).toContain('Secure');
    expect(linkTestSetCookie('abc.def', false)).not.toContain('Secure');
    expect(linkTestClearCookie(true)).toContain('Max-Age=0');
    const armed = linkTestArmHtml('https://admin.example');
    expect(armed).toContain(LINK_TEST_MESSAGE);
    expect(armed).toContain('https://admin.example');
    expect(armed).not.toContain("'*'");
    const html = linkTestCaptureHtml('https://go.example/r/roof?sub1=nw_clk', 'https://admin.example');
    expect(html).toContain('https://go.example/r/roof?sub1=nw_clk');
    expect(html).toContain('https://admin.example');
    expect(html).not.toContain('resolvePublicRedirect');
  });

  it('rejects a token that was not issued for this test', () => {
    const token = issueLinkTestToken('https://admin.example', 1_000, 'test-key');
    expect(readLinkTestToken(token, 1_000, 'test-key')?.origin).toBe('https://admin.example');
    expect(readLinkTestToken(token, 1_000, 'other-key')).toBeNull();
    expect(readLinkTestToken('not-a-token', 1_000, 'test-key')).toBeNull();
    expect(readLinkTestToken(token, 1_000 + 11 * 60 * 1000, 'test-key')).toBeNull();
  });
});
