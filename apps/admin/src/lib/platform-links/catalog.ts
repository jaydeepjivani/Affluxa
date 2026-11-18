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

export type PlatformLink = {
  path: string;
  /** UI for a rendered screen, API for a route handler. */
  kind: LinkKind;
  methods: readonly string[];
  surface: LinkSurface;
  name: string;
  /** Admin screens with no route parameters can be opened from the catalog. */
  navigable: boolean;
};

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
  const links = [
    ...applyAdminNav(scanAdminApp(appDir)),
    ...affiliatePortalLinks(),
  ];
  links.sort(compareLinks);
  return links;
}

export function filterPlatformLinks(
  links: readonly PlatformLink[],
  query: { flag?: string; q?: string },
): PlatformLink[] {
  const flag = query.flag === 'UI' || query.flag === 'API' ? query.flag : '';
  const q = (query.q ?? '').trim().toLowerCase();
  return links.filter((link) => {
    if (flag && link.kind !== flag) return false;
    if (!q) return true;
    const haystack = [
      link.path,
      link.kind,
      link.surface,
      link.name,
      link.methods.join(' '),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function countByKind(links: readonly PlatformLink[]): { ui: number; api: number } {
  return {
    ui: links.filter((link) => link.kind === 'UI').length,
    api: links.filter((link) => link.kind === 'API').length,
  };
}

function scanAdminApp(appDir: string): PlatformLink[] {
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
function applyAdminNav(links: PlatformLink[]): PlatformLink[] {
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
  if (path === '/api/v1/integration' || path.startsWith('/api/v1/integration/')) {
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

function affiliatePortalLinks(): PlatformLink[] {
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

function compareLinks(a: PlatformLink, b: PlatformLink): number {
  if (a.kind !== b.kind) return a.kind === 'UI' ? -1 : 1;
  const byPath = a.path.localeCompare(b.path);
  if (byPath !== 0) return byPath;
  return a.surface.localeCompare(b.surface);
}
