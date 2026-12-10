import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import {
  AFFILIATE_PORTAL_NAV,
  AFFILIATE_PROTECTED_ROUTES,
} from '@affluxa/shared';
import { ADMIN_NAV } from '@affluxa/ui';

/** Screen versus route handler. This is the flag shown on the catalog page. */
export const LINK_KINDS = ['UI', 'API'] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

export const LINK_SURFACES = [
  'Admin',
  'Affiliate portal',
  'Integration',
  'Webhook',
  'Public',
] as const;
export type LinkSurface = (typeof LINK_SURFACES)[number];

/** Product modules from the AFFLUXA roadmap, in delivery order. */
export const PLATFORM_MODULES = [
  {
    id: 'M01',
    name: 'Foundation & system configuration',
    summary: 'Sign-in, session callback, system settings, and this catalog.',
  },
  {
    id: 'M02',
    name: 'Admin management',
    summary: 'Affiliates, campaigns, assignments, landing pages, and parameters.',
  },
  {
    id: 'M03',
    name: 'Lead & tracking management',
    summary: 'Lead records, tracking links, and postbacks.',
  },
  {
    id: 'M04',
    name: 'Dynamic link rotator',
    summary: 'Rotator admin and the public redirect.',
  },
  {
    id: 'M05',
    name: 'Affiliate portal',
    summary: 'Affiliate sign-in, home, profile, and own links.',
  },
  {
    id: 'M06',
    name: 'WhatsApp notifications',
    summary: 'Templates, rules, worker, logs, and the GREEN-API webhook.',
  },
  {
    id: 'M07',
    name: 'Invoice & payment management',
    summary: 'Admin and affiliate invoice and payment URLs.',
  },
  {
    id: 'M08',
    name: 'Analytics, reporting & audit',
    summary: 'Dashboards, reports, exports, and the audit log.',
  },
  {
    id: 'M09',
    name: 'Lead ingestion & CI4 integration',
    summary: 'Integration admin and the CI4 ingestion API.',
  },
] as const;

export type PlatformModuleId = (typeof PLATFORM_MODULES)[number]['id'];

export type PlatformModule = (typeof PLATFORM_MODULES)[number];

export type PlatformLink = {
  path: string;
  /** UI for a rendered screen, API for a route handler. */
  kind: LinkKind;
  methods: readonly string[];
  surface: LinkSurface;
  name: string;
  /** Admin screens with no route parameters can be opened from the catalog. */
  navigable: boolean;
  moduleId: PlatformModuleId;
  /** Recently added screens highlighted on the catalog with a New badge. */
  isNew?: boolean;
};

/** Paths that should show a New badge on /platform-links. */
export const NEW_PLATFORM_PATHS = [
  '/help',
  '/campaign-parameters/new',
  '/postbacks/new',
  '/postbacks/dispatch',
  '/postbacks/logs',
  '/tracking-links/new',
  '/tracking-links/test',
  '/integrations/request-logs',
  '/integrations/webhook',
] as const;

export type PlatformLinkSection = PlatformModule & {
  links: PlatformLink[];
};

type ScannedLink = Omit<PlatformLink, 'moduleId'>;

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;

const PAGE_FILES = new Set(['page.tsx', 'page.ts', 'page.jsx']);
const ROUTE_FILES = new Set(['route.ts', 'route.tsx']);

const AFFILIATE_PUBLIC_UI: readonly { path: string; name: string }[] = [
  { path: '/login', name: 'Sign in' },
  { path: '/reset-password', name: 'Reset password' },
];

export function resolveAdminAppDir(cwd = process.cwd()): string {
  const candidates = [
    join(cwd, 'src/app'),
    join(cwd, 'apps/admin/src/app'),
  ];
  for (const dir of candidates) {
    if (existsSync(join(dir, 'layout.tsx'))) return dir;
  }
  throw new Error('Admin app directory not found.');
}

export function listPlatformLinks(appDir = resolveAdminAppDir()): PlatformLink[] {
  const newPaths = new Set<string>(NEW_PLATFORM_PATHS);
  const links = [
    ...applyAdminNav(scanAdminApp(appDir)),
    ...affiliatePortalLinks(),
  ].map((link) => ({
    ...link,
    moduleId: moduleIdFor(link),
    isNew: newPaths.has(link.path),
  }));
  links.sort(compareLinks);
  return links;
}

export function filterPlatformLinks(
  links: readonly PlatformLink[],
  query: { flag?: string; q?: string; module?: string },
): PlatformLink[] {
  const flag = query.flag === 'UI' || query.flag === 'API' ? query.flag : '';
  const moduleId = isModuleId(query.module) ? query.module : '';
  const q = (query.q ?? '').trim().toLowerCase();
  return links.filter((link) => {
    if (flag && link.kind !== flag) return false;
    if (moduleId && link.moduleId !== moduleId) return false;
    if (!q) return true;
    const module = platformModule(link.moduleId);
    const haystack = [
      link.path,
      link.kind,
      link.surface,
      link.name,
      link.moduleId,
      module.name,
      link.methods.join(' '),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function groupPlatformLinks(links: readonly PlatformLink[]): PlatformLinkSection[] {
  return PLATFORM_MODULES.flatMap((module) => {
    const sectionLinks = links.filter((link) => link.moduleId === module.id);
    if (sectionLinks.length === 0) return [];
    return [{ ...module, links: sectionLinks }];
  });
}

export function isModuleId(value: string | undefined): value is PlatformModuleId {
  return PLATFORM_MODULES.some((module) => module.id === value);
}

export function platformModule(id: PlatformModuleId): PlatformModule {
  const module = PLATFORM_MODULES.find((item) => item.id === id);
  if (!module) throw new Error(`Unknown platform module ${id}.`);
  return module;
}

export function countByKind(links: readonly PlatformLink[]): { ui: number; api: number } {
  return {
    ui: links.filter((link) => link.kind === 'UI').length,
    api: links.filter((link) => link.kind === 'API').length,
  };
}

function scanAdminApp(appDir: string): ScannedLink[] {
  const files = walkRouteFiles(appDir);
  return files.map((file) => {
    const rel = relative(appDir, file);
    const fileName = rel.split(sep).pop() ?? rel;
    const path = routePathFromFile(rel);
    const kind: LinkKind = PAGE_FILES.has(fileName) ? 'UI' : 'API';
    const methods = kind === 'API' ? methodsFromSource(readFileSync(file, 'utf8')) : [];
    return {
      path,
      kind,
      methods,
      surface: surfaceForAdminPath(path),
      name: nameForPath(path),
      navigable: kind === 'UI' && !path.includes('['),
    };
  });
}

/** Nav targets are links the shell already uses, even when the screen is not built yet. */
function applyAdminNav(links: ScannedLink[]): ScannedLink[] {
  const labels = new Map<string, string>(
    ADMIN_NAV.map((item) => [item.href, item.label]),
  );
  const present = new Set(
    links.filter((link) => link.surface === 'Admin' && link.kind === 'UI').map((link) => link.path),
  );
  const labeled = links.map((link) => {
    const label = labels.get(link.path);
    if (link.kind === 'UI' && link.surface === 'Admin' && label) {
      return { ...link, name: label };
    }
    return link;
  });
  for (const item of ADMIN_NAV) {
    if (present.has(item.href)) continue;
    labeled.push({
      path: item.href,
      kind: 'UI',
      methods: [],
      surface: 'Admin',
      name: item.label,
      navigable: false,
    });
  }
  return labeled;
}

function walkRouteFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    if (entry.name.startsWith('@')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...walkRouteFiles(full));
      continue;
    }
    if (PAGE_FILES.has(entry.name) || ROUTE_FILES.has(entry.name)) {
      found.push(full);
    }
  }
  return found;
}

function routePathFromFile(rel: string): string {
  const parts = rel.split(sep);
  parts.pop();
  const segments = parts.filter(
    (part) => part.length > 0 && !(part.startsWith('(') && part.endsWith(')')),
  );
  if (segments.length === 0) return '/';
  return `/${segments.join('/')}`;
}

function methodsFromSource(source: string): string[] {
  return HTTP_METHODS.filter((method) => {
    const pattern = new RegExp(
      `export\\s+(?:async\\s+)?function\\s+${method}\\b|export\\s+const\\s+${method}\\b`,
    );
    return pattern.test(source);
  });
}

function surfaceForAdminPath(path: string): LinkSurface {
  if (
    path === '/api/v1/integration' ||
    path.startsWith('/api/v1/integration/') ||
    path === '/api/v2/integration' ||
    path.startsWith('/api/v2/integration/')
  ) {
    return 'Integration';
  }
  if (path === '/api/webhooks' || path.startsWith('/api/webhooks/')) {
    return 'Webhook';
  }
  if (path === '/api/affiliate' || path.startsWith('/api/affiliate/')) {
    return 'Affiliate portal';
  }
  if (path.startsWith('/api/')) return 'Admin';
  if (path === '/auth/callback' || path === '/r' || path.startsWith('/r/')) {
    return 'Public';
  }
  return 'Admin';
}

function affiliatePortalLinks(): ScannedLink[] {
  const byPath = new Map<string, string>();
  for (const item of AFFILIATE_PORTAL_NAV) {
    byPath.set(item.href, item.label);
  }
  for (const item of AFFILIATE_PUBLIC_UI) {
    if (!byPath.has(item.path)) byPath.set(item.path, item.name);
  }
  for (const path of AFFILIATE_PROTECTED_ROUTES) {
    if (!byPath.has(path)) byPath.set(path, nameForPath(path));
  }
  return [...byPath.entries()].map(([path, name]) => ({
    path,
    kind: 'UI' as const,
    methods: [],
    surface: 'Affiliate portal' as const,
    name,
    navigable: false,
  }));
}

function nameForPath(path: string): string {
  if (path === '/') return 'Home';
  if (path === '/auth/callback') return 'Auth callback';
  if (path === '/r/[slug]') return 'Rotator redirect';
  if (path === '/campaign-parameters/new') return 'Add new profile';
  if (path === '/postbacks/new') return 'Add new postback';
  if (path === '/postbacks/dispatch') return 'Manual dispatch (admin test)';
  if (path === '/postbacks/logs') return 'Dispatch logs';
  if (path === '/tracking-links/new') return 'Create tracking link';
  if (path === '/tracking-links/test') return 'Test partner link';
  if (path === '/tracking-domains/new') return 'Add tracking domain';
  if (path === '/integrations/request-logs') return 'Recent request logs';
  if (path === '/integrations/webhook') return 'CI4 webhook API';
  if (path === '/postbacks') return 'Configured postbacks';
  if (path === '/help') return 'Help & Guides';
  if (path === '/help/[slug]') return 'Help guide';
  const parts = path.split('/').filter(Boolean);
  const start = parts[0] === 'api' ? 1 : 0;
  const body = parts.slice(start);
  return body
    .map((part, index) => {
      if (part.startsWith('[') && part.endsWith(']')) {
        return index === body.length - 1 ? 'Detail' : humanize(part.slice(1, -1));
      }
      return humanize(part);
    })
    .join(' / ');
}

function humanize(segment: string): string {
  return segment
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[-_]/)
    .filter(Boolean)
    .map((word) => {
      if (word.toLowerCase() === 'id') return 'ID';
      if (word.toLowerCase() === 'api') return 'API';
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function moduleIdFor(link: { path: string; surface: LinkSurface }): PlatformModuleId {
  const { path, surface } = link;
  if (matchesPath(path, ['/api/v1/integration', '/api/v2/integration', '/integrations', '/api/integrations'])) {
    return 'M09';
  }
  if (
    matchesPath(path, [
      '/whatsapp',
      '/notification-logs',
      '/api/whatsapp',
      '/api/notification-logs',
      '/api/webhooks',
      '/api/affiliate/notifications',
    ]) ||
    (surface === 'Affiliate portal' && path === '/notifications')
  ) {
    return 'M06';
  }
  if (
    matchesPath(path, [
      '/invoices',
      '/payments',
      '/api/invoices',
      '/api/payments',
      '/api/affiliate/invoices',
    ]) ||
    (surface === 'Affiliate portal' && path === '/invoices')
  ) {
    return 'M07';
  }
  if (matchesPath(path, ['/rotators', '/r', '/api/rotators'])) return 'M04';
  if (
    matchesPath(path, [
      '/leads',
      '/tracking-links',
      '/tracking-domains',
      '/postbacks',
      '/api/leads',
      '/api/tracking-links',
      '/api/tracking-domains',
      '/api/postbacks',
      '/api/affiliate/postbacks',
    ]) ||
    (surface === 'Affiliate portal' && path === '/postbacks')
  ) {
    return 'M03';
  }
  if (
    matchesPath(path, [
      '/affiliates',
      '/campaigns',
      '/assignments',
      '/landing-pages',
      '/campaign-parameters',
      '/api/affiliates',
      '/api/campaigns',
      '/api/affiliate-campaigns',
      '/api/landing-pages',
      '/api/campaign-parameter-profiles',
      '/api/campaign-parameter-mappings',
      '/employees',
      '/account',
    ])
  ) {
    return 'M02';
  }
  if (
    (path === '/dashboard' && surface !== 'Affiliate portal') ||
    matchesPath(path, [
      '/reports',
      '/audit-logs',
      '/api/analytics',
      '/api/audit-logs',
      '/api/affiliate/reports',
    ])
  ) {
    return 'M08';
  }
  if (surface === 'Affiliate portal') return 'M05';
  return 'M01';
}

function matchesPath(path: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

function compareLinks(a: PlatformLink, b: PlatformLink): number {
  const byModule =
    PLATFORM_MODULES.findIndex((module) => module.id === a.moduleId) -
    PLATFORM_MODULES.findIndex((module) => module.id === b.moduleId);
  if (byModule !== 0) return byModule;
  if (a.kind !== b.kind) return a.kind === 'UI' ? -1 : 1;
  const byPath = a.path.localeCompare(b.path);
  if (byPath !== 0) return byPath;
  return a.surface.localeCompare(b.surface);
}
