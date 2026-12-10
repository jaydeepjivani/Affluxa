import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { AFFILIATE_PORTAL_NAV, AFFILIATE_PROTECTED_ROUTES } from '@affluxa/shared';
import { ADMIN_NAV } from '@affluxa/ui';
import { PlatformLinksView } from '@/components/platform-links-view';
import {
  countByKind,
  filterPlatformLinks,
  groupPlatformLinks,
  listPlatformLinks,
  PLATFORM_MODULES,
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
    expect(uiPaths.has('/integrations/webhook')).toBe(true);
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
    expect(system?.navigable).toBe(true);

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

  it('groups every link into a product module', () => {
    const expected: Record<string, string> = {
      '/login:Admin': 'M01',
      '/system:Admin': 'M01',
      '/platform-links:Admin': 'M01',
      '/api/campaigns:Admin': 'M02',
      '/api/affiliate-campaigns:Admin': 'M02',
      '/api/leads:Admin': 'M03',
      '/api/affiliate/postbacks:Affiliate portal': 'M03',
      '/r/[slug]:Public': 'M04',
      '/login:Affiliate portal': 'M05',
      '/api/affiliate/links:Affiliate portal': 'M05',
      '/api/whatsapp/worker:Admin': 'M06',
      '/api/webhooks/green-api:Webhook': 'M06',
      '/api/invoices:Admin': 'M07',
      '/api/affiliate/invoices:Affiliate portal': 'M07',
      '/dashboard:Admin': 'M08',
      '/api/analytics/export:Admin': 'M08',
      '/api/v1/integration/leads:Integration': 'M09',
      '/api/v2/integration/leads:Integration': 'M09',
    };
    for (const [key, moduleId] of Object.entries(expected)) {
      const [path, surface] = key.split(':');
      const link = links.find((item) => item.path === path && item.surface === surface);
      expect(link?.moduleId, key).toBe(moduleId);
    }

    const sections = groupPlatformLinks(links);
    expect(sections.map((section) => section.id)).toEqual(PLATFORM_MODULES.map((module) => module.id));
    expect(sections.reduce((sum, section) => sum + section.links.length, 0)).toBe(links.length);

    const onlyRotator = filterPlatformLinks(links, { module: 'M04' });
    expect(onlyRotator.length).toBeGreaterThan(0);
    expect(onlyRotator.every((link) => link.moduleId === 'M04')).toBe(true);
    expect(groupPlatformLinks(onlyRotator)).toHaveLength(1);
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
        moduleId: '',
        uiCount: countByKind(links).ui,
        apiCount: countByKind(links).api,
      }),
    );

    expect(html).toContain('id="module-M03"');
    expect(html).toContain('Lead &amp; tracking management');
    expect(html).toContain('data-flag="UI"');
    expect(html).toContain('data-flag="API"');
    expect(html).toContain('>UI<');
    expect(html).toContain('>API<');
    expect(html).not.toContain('href="/api/leads"');
    expect(html).toContain('href="/leads"');
    expect(html).toContain('name="flag"');
    expect(html).toContain('name="module"');
  });

  it('keeps the catalog behind admin sign-in', () => {
    expect(isPublicPath('/platform-links')).toBe(false);
  });

  it('marks newly split screens with isNew and friendly names', () => {
    const expected = [
      '/campaign-parameters/new',
      '/postbacks/new',
      '/postbacks/dispatch',
      '/postbacks/logs',
      '/tracking-links/new',
      '/tracking-links/test',
      '/integrations/request-logs',
    ];
    for (const path of expected) {
      const link = links.find(
        (item) => item.path === path && item.surface === 'Admin' && item.kind === 'UI',
      );
      expect(link?.isNew, path).toBe(true);
      expect(link?.navigable, path).toBe(true);
    }
    expect(
      links.find((item) => item.path === '/campaign-parameters/new')?.name,
    ).toBe('Add new profile');
    expect(links.find((item) => item.path === '/postbacks/new')?.name).toBe(
      'Add new postback',
    );
    expect(links.find((item) => item.path === '/postbacks/dispatch')?.name).toBe(
      'Manual dispatch (admin test)',
    );
    expect(links.find((item) => item.path === '/postbacks/logs')?.name).toBe(
      'Dispatch logs',
    );
    expect(links.find((item) => item.path === '/tracking-links/new')?.name).toBe(
      'Create tracking link',
    );
    expect(links.find((item) => item.path === '/tracking-links/test')?.name).toBe(
      'Test partner link',
    );
    expect(
      links.find((item) => item.path === '/integrations/request-logs')?.name,
    ).toBe('Recent request logs');
  });

  it('renders New badges for newly split screens', () => {
    const sample = links.filter((link) => link.isNew);
    const html = renderToStaticMarkup(
      createElement(PlatformLinksView, {
        links: sample,
        flag: '',
        query: '',
        moduleId: '',
        uiCount: countByKind(links).ui,
        apiCount: countByKind(links).api,
      }),
    );
    expect(html).toContain('data-badge="new"');
    expect(html).toContain('>New<');
    expect(html).toContain('href="/postbacks/new"');
    expect(html).toContain('href="/integrations/request-logs"');
  });
});
