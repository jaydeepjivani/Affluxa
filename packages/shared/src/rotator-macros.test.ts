import { describe, expect, it } from 'vitest';
import {
  applyDestinationParamMappings,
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

  it('fails closed on invalid percent-encoding in macro templates', () => {
    const result = applyDestinationParamMappings(
      'https://land.example.com/offer',
      [{ param_key: 'x', macro_template: 'bad-%ZZ-value' }],
      {},
    );
    expect(result.ok).toBe(false);
  });
});
