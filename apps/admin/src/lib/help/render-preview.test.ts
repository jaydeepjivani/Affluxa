/**
 * Writes static HTML previews of Help screens for walkthrough artifacts.
 * Not a product feature — runs only when HELP_PREVIEW=1.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HelpGuideView, HelpHubView } from '@/components/help-guides-view';
import { getGuide } from './guides';
import styles from '@/app/help/help.module.css';

const ENABLED = process.env.HELP_PREVIEW === '1';

function stylesheetFromModule(): string {
  // Vitest/Vite CSS modules expose locals on the import; rebuild a tiny sheet
  // by rewriting the source file's local class names to the hashed exports.
  const source = readFileSync(new URL('../../app/help/help.module.css', import.meta.url), 'utf8');
  let css = source;
  for (const [local, hashed] of Object.entries(styles)) {
    css = css.replaceAll(`.${local}`, `.${hashed}`);
    // Also handle compound selectors already rewritten partially — use word boundaries via raw replace of `.local` only once each.
  }
  // Safer second pass: replace each local as a CSS class token.
  css = source;
  const locals = Object.entries(styles).sort((a, b) => b[0].length - a[0].length);
  for (const [local, hashed] of locals) {
    css = css.replace(new RegExp(`\\.${local}(?![A-Za-z0-9_-])`, 'g'), `.${hashed}`);
  }
  return css;
}

function page(title: string, body: string, css: string): string {
  const tokens = readFileSync(new URL('../../../../../packages/ui/src/tokens.css', import.meta.url), 'utf8');
  const components = readFileSync(
    new URL('../../../../../packages/ui/src/components.css', import.meta.url),
    'utf8',
  );
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Manrope:wght@500;600;700;800&family=JetBrains+Mono:wght@500&display=swap" rel="stylesheet" />
  <style>
    ${tokens}
    ${components}
    :root {
      --font-sans-stack: 'Manrope', system-ui, sans-serif;
      --font-display-stack: 'Fraunces', Georgia, serif;
      --font-mono-stack: 'JetBrains Mono', ui-monospace, monospace;
    }
    body { margin: 0; font-family: var(--font-sans-stack); background: var(--paper); color: var(--ink); }
    .shell { display: grid; grid-template-columns: 220px minmax(0, 1fr); min-height: 100vh; }
    .side { background: var(--plum); color: var(--on-plum); padding: 1.25rem 1rem; }
    .side .brand { font-family: var(--font-display-stack); font-size: 1.35rem; margin: 0 0 1.25rem; }
    .side nav a { display: block; color: var(--on-plum-muted); text-decoration: none; padding: 0.4rem 0.6rem; border-radius: 8px; font-size: 0.9rem; margin-bottom: 0.15rem; }
    .side nav a.active { background: var(--plum-raised); color: var(--on-plum); }
    .main { padding: 1.5rem 1.75rem 3rem; }
    ${css}
  </style>
</head>
<body>
  <div class="shell">
    <aside class="side">
      <p class="brand">Affluxa</p>
      <nav aria-label="Preview nav">
        <a class="active" href="#">Help &amp; Guides</a>
        <a href="#">Dashboard</a>
        <a href="#">Campaigns</a>
        <a href="#">Tracking Links</a>
        <a href="#">Invoices</a>
      </nav>
    </aside>
    <main class="main">${body}</main>
  </div>
</body>
</html>`;
}

describe.skipIf(!ENABLED)('help HTML preview artifacts', () => {
  it('writes hub and sample guide previews', () => {
    const outDir = '/opt/cursor/artifacts';
    mkdirSync(outDir, { recursive: true });
    const css = stylesheetFromModule();

    const hub = renderToStaticMarkup(createElement(HelpHubView));
    writeFileSync(`${outDir}/help-hub-preview.html`, page('Help hub', hub, css));

    const tracking = getGuide('tracking-links');
    expect(tracking).toBeTruthy();
    const trackingHtml = renderToStaticMarkup(createElement(HelpGuideView, { guide: tracking! }));
    writeFileSync(`${outDir}/help-tracking-links-preview.html`, page('Tracking links guide', trackingHtml, css));

    const invoices = getGuide('invoices');
    expect(invoices).toBeTruthy();
    const invoicesHtml = renderToStaticMarkup(createElement(HelpGuideView, { guide: invoices! }));
    writeFileSync(`${outDir}/help-invoices-preview.html`, page('Invoices guide', invoicesHtml, css));

    expect(hub).toContain('How Affluxa menus work together');
  });
});
