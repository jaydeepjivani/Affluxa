import { describe, expect, it } from 'vitest';
import { dispatchPreview, hostOf, logSummary, previewUrl, successRate, templateParts, urlChecks } from './postback-view';

describe('postback view helpers', () => {
  it('extracts hosts and highlights macros', () => {
    expect(hostOf('https://t.example/pb?x={click_id}')).toBe('t.example');
    const parts = templateParts('https://t.example/pb?x={click_id}&y={nope}');
    expect(parts.filter((p) => p.macro).map((p) => [p.text, p.known])).toEqual([
      ['{click_id}', true],
      ['{nope}', false],
    ]);
  });

  it('checks URL safety with the server validator', () => {
    expect(urlChecks('https://t.example/pb?x={click_id}').valid).toBe(true);
    expect(
      urlChecks(
        'https://lma.clicks9.com/npb/?token=1322b2c641394ffe8269c64e9609c0ed&m=3229&clickid={sub1}&price={payout}',
      ).valid,
    ).toBe(true);
    expect(urlChecks('https://t.example/pb?token=abc').checks.map((check) => check.text)).not.toContain(
      'No secret-like query parameter names',
    );
    const bad = urlChecks('http://localhost/pb');
    expect(bad.valid).toBe(false);
    expect(bad.checks.find((c) => c.text === 'Uses http or https')?.ok).toBe(true);
    expect(bad.checks.find((c) => c.text.startsWith('Public host'))?.ok).toBe(false);
    expect(urlChecks('http://t.example/pb?x={click_id}').valid).toBe(true);
    expect(urlChecks('https://t.example/pb?x={nope}').unknownMacros).toEqual(['{nope}']);
    expect(previewUrl('https://t.example/pb?x={click_id}')).toContain('c_8f2a91');
    expect(previewUrl('ftp://x')).toBeNull();
  });

  it('previews dispatch gates', () => {
    expect(dispatchPreview(null, 'lead.sold').fires).toBe(false);
    expect(dispatchPreview({ status: 'disabled', fire_on: ['lead.sold'] }, 'lead.sold').fires).toBe(false);
    expect(dispatchPreview({ status: 'active', fire_on: ['lead.sold'] }, 'lead.accepted').fires).toBe(false);
    expect(dispatchPreview({ status: 'active', fire_on: ['lead.sold'] }, 'lead.sold').fires).toBe(true);
    expect(dispatchPreview({ status: 'active', fire_on: ['lead.status_changed'], fire_on_status: ['sold'] }, 'lead.status_changed', 'rejected').fires).toBe(false);
    expect(dispatchPreview({ status: 'active', fire_on: ['lead.status_changed'], fire_on_status: ['sold'] }, 'lead.status_changed', 'sold').fires).toBe(true);
  });

  it('summarises attempts', () => {
    expect(successRate([])).toBe('—');
    expect(successRate([{ outcome: 'success' }, { outcome: 'failed' }, { outcome: 'skipped' }])).toBe('50%');
    expect(logSummary({ event_type: 'lead.sold', response_status: 200, latency_ms: 80, error_message: null })).toBe('lead.sold · HTTP 200 · 80 ms');
  });
});
