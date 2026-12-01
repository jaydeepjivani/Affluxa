import { describe, expect, it } from 'vitest';
import {
  applyDestinationParamMappings,
  buildRotatorRedirectUrl,
  findUnknownRotatorMacros,
  renderRotatorMacros,
  validateRotatorMacroTemplate,
} from './rotator-macros';

describe('M04.2 rotator macros', () => {
  it('rejects unknown macros', () => {
    expect(findUnknownRotatorMacros('https://x/{click_id}/{evil}')).toEqual([
      'evil',
    ]);
    expect(validateRotatorMacroTemplate('{not_real}').ok).toBe(false);
    expect(validateRotatorMacroTemplate('{click_id}').ok).toBe(true);
  });

  it('URL-encodes macro values', () => {
    const rendered = renderRotatorMacros('{subid}-{source}', {
      subid: 'a b/c',
      source: 'facebook&x=1',
    });
    expect(rendered.ok).toBe(true);
    if (rendered.ok) {
      expect(rendered.value).toBe('a%20b%2Fc-facebook%26x%3D1');
    }
  });

  it('applies destination param mappings onto https URLs', () => {
    const result = applyDestinationParamMappings(
      'https://land.example.com/offer',
      [
        { param_key: 'aff', macro_template: '{affiliate_id}' },
        { param_key: 'clk', macro_template: '{click_id}' },
      ],
      {
        affiliate_id: 'aff-1',
        click_id: 'clk_abc',
      },
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      const url = new URL(result.value);
      expect(url.searchParams.get('aff')).toBe('aff-1');
      expect(url.searchParams.get('clk')).toBe('clk_abc');
    }
  });

  it('appends campaign parameter mappings inside a hash-route landing URL', () => {
    const result = buildRotatorRedirectUrl(
      'https://www.remodelling.homes/#/v3-roofing?s_id=107&cm=rs',
      [],
      [
        { destination_param: 'source', source_key: 'affiliate_id', macro_template: '{affiliate_id}', sort_order: 0 },
        { destination_param: 's1', source_key: 'sub1', macro_template: null, sort_order: 1 },
        { destination_param: 's2', source_key: 'sub2', macro_template: '{sub2}', sort_order: 2 },
        { destination_param: 'c_id', source_key: 'click_id', macro_template: '{click_id}', sort_order: 3 },
      ],
      {
        affiliate_id: '11111111-1111-4111-8111-111111111111',
        click_id: 'clk_abc',
        subid1: 'fb',
        subid2: 'spring',
        landing_page_id: 'lp-1',
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const url = new URL(result.value);
    expect(url.search).toBe('');
    const hashQuery = new URLSearchParams(url.hash.slice(url.hash.indexOf('?') + 1));
    expect(url.hash.startsWith('#/v3-roofing?')).toBe(true);
    expect(hashQuery.get('s_id')).toBe('107');
    expect(hashQuery.get('cm')).toBe('rs');
    expect(hashQuery.get('source')).toBe('11111111-1111-4111-8111-111111111111');
    expect(hashQuery.get('s1')).toBe('fb');
    expect(hashQuery.get('s2')).toBe('spring');
    expect(hashQuery.get('c_id')).toBe('clk_abc');
  });

  it('fills buyer macros already stored on a hash-route landing URL', () => {
    const result = buildRotatorRedirectUrl(
      'https://www.remodelling.homes/#/v3-roofing?s_id=107&cm=rs&source={AFFILIATE_ID}&s1={SUBID_1}&s2={SUBID_2}&s3={SUBID_3}&c_id={UNIQUE_CLICK_ID}',
      [],
      [],
      {
        affiliate_id: '11111111-1111-4111-8111-111111111111',
        click_id: 'clk_abc',
        subid1: 'fb',
        subid2: 'spring',
        subid3: 'roof',
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const url = new URL(result.value);
    expect(url.search).toBe('');
    const hashQuery = new URLSearchParams(url.hash.slice(url.hash.indexOf('?') + 1));
    expect(url.hash.startsWith('#/v3-roofing?')).toBe(true);
    expect(hashQuery.get('s_id')).toBe('107');
    expect(hashQuery.get('cm')).toBe('rs');
    expect(hashQuery.get('source')).toBe('11111111-1111-4111-8111-111111111111');
    expect(hashQuery.get('s1')).toBe('fb');
    expect(hashQuery.get('s2')).toBe('spring');
    expect(hashQuery.get('s3')).toBe('roof');
    expect(hashQuery.get('c_id')).toBe('clk_abc');
    expect(result.value).not.toContain('{');
  });

  it('uses the landing page URL when the rotator destination is only the base address', () => {
    const result = buildRotatorRedirectUrl(
      'https://www.remodelling.homes/',
      [],
      [{ destination_param: 'source', source_key: 'affiliate_id', macro_template: '{AFFILIATE_ID}', sort_order: 0 }],
      { affiliate_id: 'aff-9', click_id: 'clk_9', landing_page_id: 'lp-1' },
      'https://www.remodelling.homes/#/v3-roofing?s_id=107&cm=rs',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const url = new URL(result.value);
    const hashQuery = new URLSearchParams(url.hash.slice(url.hash.indexOf('?') + 1));
    expect(url.hash.startsWith('#/v3-roofing?')).toBe(true);
    expect(hashQuery.get('s_id')).toBe('107');
    expect(hashQuery.get('cm')).toBe('rs');
    expect(hashQuery.get('source')).toBe('aff-9');
  });

  it('fails closed on invalid percent-encoding in macro templates', () => {
    const result = applyDestinationParamMappings(
      'https://land.example.com/offer',
      [{ param_key: 'x', macro_template: 'bad-%ZZ-value' }],
      {},
    );
    expect(result.ok).toBe(false);
  });
});
