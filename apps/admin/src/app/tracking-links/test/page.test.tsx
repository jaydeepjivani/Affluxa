import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PartnerLinkTest } from './test-form';

describe('partner link test screen', () => {
  it('asks for the partner dashboard link', () => {
    const html = renderToStaticMarkup(
      createElement(PartnerLinkTest, {
        run: async (state) => state,
        fire: async (state) => state,
      }),
    );
    expect(html).toContain('Test partner link');
    expect(html).toContain('Partner tracking link');
    expect(html).toContain('Run test');
    expect(html).toContain('name="partner_url"');
    expect(html).not.toContain('Fire postback');
  });
});
