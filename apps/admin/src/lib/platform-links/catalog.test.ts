import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { AFFILIATE_PORTAL_NAV, AFFILIATE_PROTECTED_ROUTES } from '@affluxa/shared';
import { ADMIN_NAV } from '@affluxa/ui';
import { PlatformLinksView } from '@/components/platform-links-view';
import {
  countByKind,
  filterPlatformLinks,
  listPlatformLinks,
  resolveAdminAppDir,
} from './catalog';
import { isPublicPath } from '@/lib/supabase/middleware';

describe('platform link catalog', () => {
  const links = listPlatformLinks(resolveAdminAppDir());

  it('flags every admin screen as UI and every route handler as API', () => {
    const uiPaths = new Set(
      links.filter((link) => link.kind === 'UI' && link.surface === 'Admin').map((link) => link.path),
    );
    const apiPaths = new Set(
      links.filter((link) => link.kind === 'API').map((link) => link.path),
    );

    expect(uiPaths.has('/platform-links')).toBe(true);
    expect(uiPaths.has('/dashboard')).toBe(true);
    expect(uiPaths.has('/login')).toBe(true);
    expect(apiPaths.has('/api/leads')).toBe(true);
    expect(apiPaths.has('/api/v1/integration/leads')).toBe(true);
    expect(apiPaths.has('/api/webhooks/green-api')).toBe(true);
    expect(apiPaths.has('/r/[slug]')).toBe(true);
    expect(apiPaths.has('/auth/callback')).toBe(true);
    expect(apiPaths.has('/platform-links')).toBe(false);

    for (const link of links) {
      expect(link.kind === 'UI' || link.kind === 'API').toBe(true);
      if (link.kind === 'API') {
        expect(link.methods.length).toBeGreaterThan(0);
      } else {
        expect(link.methods).toEqual([]);
      }
    }
  });

  it('includes admin navigation and affiliate portal screens', () => {
    const adminUi = links.filter((link) => link.surface === 'Admin' && link.kind === 'UI');
    for (const item of ADMIN_NAV) {
      expect(adminUi.some((link) => link.path === item.href)).toBe(true);
    }
    const system = links.find((link) => link.path === '/system' && link.surface === 'Admin');
    expect(system?.kind).toBe('UI');
    expect(system?.navigable).toBe(false);

    const affiliateUi = links.filter((link) => link.surface === 'Affiliate portal' && link.kind === 'UI');
    for (const item of AFFILIATE_PORTAL_NAV) {
      expect(affiliateUi.some((link) => link.path === item.href)).toBe(true);
    }
    for (const path of AFFILIATE_PROTECTED_ROUTES) {
      expect(affiliateUi.some((link) => link.path === path)).toBe(true);
    }
    expect(affiliateUi.some((link) => link.path === '/login')).toBe(true);
    expect(affiliateUi.some((link) => /lead/i.test(link.path))).toBe(false);
  });

  it('keeps affiliate campaign admin APIs off the affiliate portal surface', () => {
    const assignment = links.find((link) => link.path === '/api/affiliate-campaigns');
    expect(assignment?.kind).toBe('API');
    expect(assignment?.surface).toBe('Admin');
    expect(assignment?.methods).toEqual(['GET', 'POST']);

    const portal = links.find((link) => link.path === '/api/affiliate/links');
    expect(portal?.surface).toBe('Affiliate portal');
    expect(portal?.kind).toBe('API');
  });

  it('filters by the UI or API flag and by search text', () => {
    const uiOnly = filterPlatformLinks(links, { flag: 'UI' });
    const apiOnly = filterPlatformLinks(links, { flag: 'API' });
    expect(uiOnly.every((link) => link.kind === 'UI')).toBe(true);
    expect(apiOnly.every((link) => link.kind === 'API')).toBe(true);
    expect(uiOnly.length + apiOnly.length).toBe(links.length);

    const leads = filterPlatformLinks(links, { q: '/api/leads' });
    expect(leads.length).toBeGreaterThan(0);
    expect(leads.every((link) => link.path.includes('/api/leads'))).toBe(true);

    const counts = countByKind(links);
    expect(counts.ui).toBe(uiOnly.length);
    expect(counts.api).toBe(apiOnly.length);
    expect(counts.ui).toBeGreaterThan(0);
    expect(counts.api).toBeGreaterThan(0);
  });

  it('renders the flag on every row and does not link API handlers', () => {
    const sample = filterPlatformLinks(links, { q: 'leads' }).slice(0, 8);
    const html = renderToStaticMarkup(
      createElement(PlatformLinksView, {
        links: sample,
        flag: '',
        query: 'leads',
        uiCount: countByKind(links).ui,
        apiCount: countByKind(links).api,
      }),
    );

    expect(html).toContain('data-flag="UI"');
    expect(html).toContain('data-flag="API"');
    expect(html).toContain('>UI<');
    expect(html).toContain('>API<');
    expect(html).not.toContain('href="/api/leads"');
    expect(html).toContain('href="/leads"');
    expect(html).toContain('name="flag"');
  });

  it('keeps the catalog behind admin sign-in', () => {
    expect(isPublicPath('/platform-links')).toBe(false);
  });
});
