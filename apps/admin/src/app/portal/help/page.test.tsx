import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PortalHelpScreen } from './page';

const shell = {
  user: { name: 'Sam de Vries', email: 'sam@example.com' },
  company: { name: 'Northwind Media', detail: '3 active campaigns · EUR' },
  brand: 'Affluxa',
  greeting: 'Good morning, Sam',
};

function render(contact = { email: null as string | null, phone: null as string | null, website: null as string | null }) {
  return renderToStaticMarkup(createElement(PortalHelpScreen, { shell, timezone: 'Europe/Amsterdam', contact }));
}

describe('/portal/help', () => {
  it('answers the portal FAQ from the shared contracts', () => {
    const html = render();
    expect(html).toContain('What data does the portal show?');
    expect(html).toContain('never shows lead details');
    expect(html).toContain('click_id');
    expect(html).toContain('sub1 / sub2 / sub3 / sub4 / sub5');
    expect(html).toContain('{payout}');
    expect(html).toContain('lead.accepted');
    expect(html).toContain('lead status <code>sold</code>');
    expect(html).not.toContain('lead.sold');
    expect(html).toContain('PDF, PNG or JPEG only, up to 10 MB');
    expect(html).toContain('Upload needed');
    expect(html).toContain('Needs changes');
    expect(html).toContain('E.164');
    expect(html).toContain('Europe/Amsterdam');
  });

  it('links to the other portal pages', () => {
    const html = render();
    for (const href of ['/portal/dashboard', '/portal/links', '/portal/postbacks', '/portal/invoices', '/portal/notifications', '/portal/profile', '/portal/settings']) {
      expect(html).toContain(`href="${href}"`);
    }
    expect(html).toContain('aria-current="page"');
  });

  it('uses the configured support contact, and stays generic without one', () => {
    const generic = render();
    expect(generic).toContain('account manager');
    expect(generic).not.toContain('mailto:');
    const configured = render({ email: 'partners@example.com', phone: '+31 20 123 4567', website: null });
    expect(configured).toContain('href="mailto:partners@example.com"');
    expect(configured).toContain('href="tel:+31201234567"');
  });
});
