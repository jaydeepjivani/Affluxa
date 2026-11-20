import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ADMIN_NAV } from '@affluxa/ui';
import { HelpGuideView, HelpHubView } from '@/components/help-guides-view';
import {
  assertGuideCatalogValid,
  getGuide,
  GUIDES,
  GUIDE_GROUPS,
  listGuides,
  WORKFLOW_STEPS,
} from './guides';

describe('help guide catalog', () => {
  it('has unique slugs and valid cross-links', () => {
    expect(assertGuideCatalogValid()).toEqual([]);
    expect(listGuides().length).toBeGreaterThanOrEqual(20);
    expect(GUIDE_GROUPS.length).toBe(7);
    expect(WORKFLOW_STEPS).toHaveLength(7);
  });

  it('covers every admin nav screen with a guide openHref or dedicated portal guide', () => {
    const openHrefs = new Set(
      GUIDES.map((guide) => guide.openHref).filter((href): href is string => Boolean(href)),
    );
    for (const item of ADMIN_NAV) {
      if (item.href === '/help') continue;
      expect(openHrefs.has(item.href)).toBe(true);
    }
    expect(getGuide('affiliate-portal')).toBeTruthy();
    expect(getGuide('getting-started')).toBeTruthy();
  });

  it('renders the hub and a detail guide', () => {
    const hub = renderToStaticMarkup(createElement(HelpHubView));
    expect(hub).toContain('How Affluxa menus work together');
    expect(hub).toContain('Create the campaign');
    expect(hub).toContain('Help → Getting started');

    const guide = getGuide('tracking-links');
    expect(guide).toBeTruthy();
    const detail = renderToStaticMarkup(createElement(HelpGuideView, { guide: guide! }));
    expect(detail).toContain('Tracking links');
    expect(detail).toContain('Assign the affiliate first');
    expect(detail).toContain('Linked menus');
    expect(detail).toContain('/help/assignments');
  });

  it('documents invoice upload and campaign → link assignment flow', () => {
    const invoices = getGuide('invoices')!;
    expect(invoices.setup.some((step) => /upload/i.test(step.title + step.detail))).toBe(true);
    expect(invoices.linked.some((link) => link.slug === 'affiliate-portal')).toBe(true);

    const tracking = getGuide('tracking-links')!;
    expect(tracking.linked.map((link) => link.slug)).toEqual(
      expect.arrayContaining(['assignments', 'campaigns', 'rotators']),
    );

    const campaigns = getGuide('campaigns')!;
    expect(campaigns.setup[0]?.title).toMatch(/draft campaign/i);
  });
});
