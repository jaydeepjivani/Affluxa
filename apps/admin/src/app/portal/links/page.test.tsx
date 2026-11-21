import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AffiliateOwnLinks } from '@affluxa/shared';
import { PortalLinksScreen } from './page';

const AFF = '11111111-1111-4111-8111-111111111111';
const CMP = '22222222-2222-4222-8222-222222222222';
const URL_ = `https://go.example.com/t/${CMP}?affiliate_id=${AFF}&campaign_id=${CMP}&click_id=clk_abc`;

const links: AffiliateOwnLinks = {
  campaigns: [
    {
      kind: 'campaign',
      campaign_id: CMP,
      campaign_name: 'Solar NL',
      campaign_status: 'active',
      assignment_status: 'active',
      tracking_url: URL_,
      click_id: 'clk_abc',
      macros_guidance: [],
    },
  ],
  rotators: [
    {
      kind: 'rotator',
      rotator_id: 'r1',
      rotator_name: 'Energy mix',
      rotator_slug: 'energy-mix',
      campaign_id: CMP,
      campaign_name: 'Solar NL',
      public_url: 'https://go.example.com/r/energy-mix?affiliate_id=x',
    },
  ],
};

const generate = async () => ({ status: 'idle' as const });

type Props = Parameters<typeof PortalLinksScreen>[0];
const render = (over: Partial<Props> = {}) =>
  renderToStaticMarkup(
    createElement(PortalLinksScreen, {
      user: { name: 'Sam de Vries' },
      company: { name: 'Northwind Media', detail: '1 active campaign · EUR' },
      greeting: 'Good morning, Sam',
      result: { ok: true, value: links },
      ...over,
    }),
  );

describe('portal links', () => {
  it('renders copy, campaign and rotator links with copy/share and guidance', () => {
    const html = render();
    expect(html).toContain('Your assigned campaign and rotator links. Rotator admin configuration is not exposed.');
    expect(html).toContain('Campaign links');
    expect(html).toContain('Solar NL');
    expect(html).toContain('Active assignment · click_id clk_abc');
    expect(html).toContain('Copy link');
    expect(html).toContain('Share');
    expect(html).toContain('Rotator links');
    expect(html).toContain('Energy mix');
    expect(html).toContain('https://go.example.com/r/energy-mix?affiliate_id=x');
    expect(html).toContain('Weights, caps and destinations are managed by the platform');
    expect(html).toContain('Which link should I use?');
    expect(html).toContain('sub1 / sub2 / sub3 / sub4 / sub5');
    expect(html).toContain('affiliate_id and campaign_id are locked server-side and cannot be retargeted');
    expect(html).toContain('href="/portal/postbacks"');
    expect(html).toContain('name="q"');
    // No builder without the generate permission/action.
    expect(html).not.toContain('Customize this link');
  });

  it('renders the link builder fields when generation is allowed', () => {
    const html = render({ generate });
    expect(html).toContain('Customize this link');
    expect(html).toContain(`name="campaign_id" value="${CMP}"`);
    for (const name of ['sub1', 'sub2', 'sub3', 'sub4', 'sub5', 'source']) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toContain('maxLength="200"');
    expect(html).toContain('🔒 click_id (new)');
    expect(html).toContain('auto-generated');
    expect(html).toContain('Create link');
    expect(html).not.toContain('name="base_url"');
    expect(html).not.toContain('name="affiliate_id"');
  });

  it('lists saved variants per campaign', () => {
    const html = render({
      variants: {
        ok: true,
        value: { [CMP]: { total: 7, items: [{ id: 'v1', url: 'https://go.example.com/v1', click_id: 'clk_v1', tags: ['sub1=fb'], created: '18 Nov 2026, 10:00' }] } },
      },
    });
    expect(html).toContain('Your variants · latest 1 of 7');
    expect(html).toContain('sub1=fb');
    expect(html).toContain('18 Nov 2026, 10:00');
    expect(html).toContain('clk_v1');
  });

  it('filters by search and shows a no-match note', () => {
    const html = render({ q: 'energy' });
    expect(html).not.toContain('Campaign links');
    expect(html).toContain('Energy mix');
    expect(render({ q: 'zzz' })).toContain('No links match “zzz”');
  });

  it('shows the empty and error states', () => {
    const empty = render({ result: { ok: true, value: { campaigns: [], rotators: [] } } });
    expect(empty).toContain('No campaigns assigned yet');
    expect(empty).not.toContain('name="q"');
    const error = render({ result: { ok: false, error: 'boom', status: 500 } });
    expect(error).toContain('We couldn&#x27;t load your links');
    expect(error).toContain('Links you already shared keep working.');
    expect(error).toContain('role="alert"');
  });
});
