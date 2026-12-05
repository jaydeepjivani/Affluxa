import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ParameterProfileRecord } from '@affluxa/shared';
import { CampaignParametersScreen } from './page';
import { NewProfileScreen } from './new/page';

const user = { name: 'Ada Lovelace', detail: 'admin' };
const CAMP = '22222222-2222-4222-8222-222222222222';
const profile: ParameterProfileRecord = {
  id: '55555555-5555-4555-8555-555555555555',
  campaign_id: CAMP,
  name: 'Default tracking',
  status: 'active',
  description: 'Main traffic',
  created_at: '2026-11-01T10:00:00.000Z',
  updated_at: '2026-11-01T10:00:00.000Z',
};
const campaigns = [{ id: CAMP, name: 'Solar NL' }];

function screen(params: Record<string, string>, overrides: Partial<Parameters<typeof CampaignParametersScreen>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(CampaignParametersScreen, {
      user,
      brand: 'AFFLUXA',
      params,
      profiles: { ok: true, value: [profile] },
      mappings: null,
      campaigns,
      landingPages: [],
      ...overrides,
    }),
  );
}

describe('campaign parameters', () => {
  it('lists profiles with campaign names and keeps filters', () => {
    const html = screen({});
    expect(html).toContain('Campaign parameters');
    expect(html).toContain('Default tracking');
    expect(html).toContain('Solar NL');
    expect(html).toContain('click_id');
    expect(html).toContain('service_role');
    expect(html).toContain('name="q"');
    expect(html).toContain('name="campaign_id"');
    expect(html).toContain('name="pageSize"');
    expect(html).toContain(`profile_id=${profile.id}`);
    expect(html).toContain('Select a profile');
  });

  it('shows mappings and the add-mapping form for the selected profile', () => {
    const html = screen(
      { profile_id: profile.id, saved: '1' },
      {
        mappings: {
          ok: true,
          value: [
            { id: 'm1', profile_id: profile.id, landing_page_id: null, source_key: 'click_id', destination_param: 'cid', macro_template: null, is_required: true, sort_order: 0, created_at: '', updated_at: '' },
          ],
        },
      },
    );
    expect(html).toContain('Saved.');
    expect(html).toContain('Mappings for profile');
    expect(html).toContain('cid');
    for (const name of ['profile_id', 'source_key', 'destination_param', 'macro_template', 'sort_order', 'is_required', 'landing_page_id']) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toContain('Outbound URL preview');
  });

  it('renders error and empty states', () => {
    expect(screen({ error: 'reserved/internal parameter keys are not allowed.' })).toContain('Action failed');
    expect(screen({}, { profiles: { ok: false, error: 'Failed to list profiles.' } })).toContain('Unable to load profiles');
    expect(screen({}, { profiles: { ok: true, value: [] } })).toContain('No profiles yet');
    expect(screen({ q: 'zzz' })).toContain('No profiles match');
    expect(screen({ profile_id: profile.id }, { mappings: { ok: false, error: 'Failed to list mappings.' } })).toContain('Unable to load mappings');
  });
});

describe('new profile', () => {
  const page = { items: [{ id: CAMP, name: 'Solar NL', status: 'active' }] };
  const render = (params: Record<string, string>, campaignsResult: unknown) =>
    renderToStaticMarkup(
      createElement(NewProfileScreen, {
        user,
        brand: 'AFFLUXA',
        params,
        campaigns: campaignsResult as Parameters<typeof NewProfileScreen>[0]['campaigns'],
        existingProfiles: [{ id: profile.id, campaign_id: CAMP, name: profile.name, status: profile.status }],
      }),
    );

  it('posts campaign_id, name, status, description and preselects ?campaign_id', () => {
    const html = render({ campaign_id: CAMP }, { ok: true, value: page });
    for (const name of ['campaign_id', 'name', 'status', 'description', 'source_profile_id']) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toMatch(new RegExp(`<option value="${CAMP}" selected="">`));
    expect(html).toMatch(/name="status" checked="" value="draft"/);
    expect(html).toContain('Default tracking');
    expect(html).toContain('Copy mappings from');
    expect(html).toContain('Don&#x27;t copy');
    expect(html).toContain(`value="${profile.id}"`);
    expect(html).toContain('Leave empty to start with no mappings.');
    expect(html).toContain('Default tracking - Solar NL');
  });

  it('lists every profile as profile name - campaign name', () => {
    const otherCampaign = '99999999-9999-4999-8999-999999999999';
    const html = renderToStaticMarkup(
      createElement(NewProfileScreen, {
        user,
        brand: 'AFFLUXA',
        params: {},
        campaigns: {
          ok: true,
          value: {
            items: [
              { id: CAMP, name: 'Solar NL', status: 'active' },
              { id: otherCampaign, name: 'Roofing UK', status: 'draft' },
            ],
          },
        } as Parameters<typeof NewProfileScreen>[0]['campaigns'],
        existingProfiles: [
          { id: profile.id, campaign_id: CAMP, name: profile.name, status: profile.status },
          {
            id: '66666666-6666-4666-8666-666666666666',
            campaign_id: otherCampaign,
            name: 'Other campaign map',
            status: 'draft',
          },
        ],
      }),
    );
    expect(html).toContain('Default tracking - Solar NL');
    expect(html).toContain('Other campaign map - Roofing UK');
    expect(html).not.toContain('Select a campaign to copy');
  });

  it('shows error, unavailable and no-campaign states', () => {
    expect(render({ error: 'name is required.' }, { ok: true, value: page })).toContain('Could not create profile');
    expect(render({}, { ok: false, error: 'Failed to list campaigns.' })).toContain('Campaigns unavailable');
    expect(render({}, { ok: true, value: { items: [] } })).toContain('Create a campaign first');
  });
});
