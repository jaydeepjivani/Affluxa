import { describe, expect, it } from 'vitest';
import {
  getRotatorMemoryStore,
  roleHasPermission,
  validateRotatorWrite,
} from '@affluxa/shared';
import {
  createRotator,
  resolvePublicRedirect,
  setDestinationParams,
  updateDestination,
  upsertDestination,
  validateDestinationPayload,
} from './rotator-service';

describe('M04 rotator admin service', () => {
  it('gates rotator admin behind rotators.manage', () => {
    expect(roleHasPermission('admin', 'rotators.manage')).toBe(true);
    expect(roleHasPermission('affiliate', 'rotators.manage')).toBe(false);
  });

  it('creates rotator, destination and safe redirect', async () => {
    const store = getRotatorMemoryStore();
    store.reset();

    const created = await createRotator(
      {
        name: 'Test Rotator',
        slug: 'test-rotator',
        status: 'active',
        timezone: 'UTC',
      },
      'actor-1',
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const dest = await upsertDestination(
      {
        rotator_id: created.value.id,
        landing_page_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        label: 'Primary',
        weight: 5,
        daily_cap: 100,
        destination_url: 'https://land.example.com/primary',
      },
      'actor-1',
    );
    expect(dest.ok).toBe(true);
    if (!dest.ok) return;

    const params = await setDestinationParams(
      dest.value.id,
      [{ param_key: 'click', macro_template: '{click_id}' }],
      'actor-1',
    );
    expect(params.ok).toBe(true);

    const redirect = await resolvePublicRedirect({
      slug: 'test-rotator',
      searchParams: new URLSearchParams({
        affiliate_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      }),
      userAgent: 'vitest',
    });
    expect(redirect.ok).toBe(true);
    if (!redirect.ok) return;
    expect(redirect.redirect_url.startsWith('https://')).toBe(true);
    expect(redirect.click_id.startsWith('clk_')).toBe(true);
  });

  it('rejects invalid rotator and private destination payloads', () => {
    expect(validateRotatorWrite({ name: '', slug: 'x' }).ok).toBe(false);
    expect(
      validateDestinationPayload({
        rotator_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        landing_page_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        label: 'x',
        weight: 1,
        destination_url: 'https://192.168.0.5/x',
      }).ok,
    ).toBe(false);
  });
});

describe('updateDestination', () => {
  it('edits a destination in place, keeping its round-robin weight', async () => {
    const store = getRotatorMemoryStore();
    store.reset();
    const created = await createRotator({ name: 'Edit Rotator', slug: 'edit-rotator', status: 'active', timezone: 'UTC' }, 'actor-1');
    if (!created.ok) throw new Error(created.error);
    const base = {
      rotator_id: created.value.id,
      landing_page_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      label: 'A',
      weight: 2,
      daily_cap: 5,
      status: 'active',
      is_fallback: false,
      sort_order: 3,
      destination_url: 'https://example.com/land',
    };
    const dest = await upsertDestination(base, 'actor-1');
    if (!dest.ok) throw new Error(dest.error);
    store.destinations.set(dest.value.id, { ...dest.value, current_weight: 7 });

    const paused = await updateDestination(dest.value.id, { ...base, status: 'paused' }, 'actor-1');
    expect(paused.ok && paused.value).toMatchObject({ id: dest.value.id, status: 'paused', sort_order: 3, current_weight: 7, daily_cap: 5 });
    expect((await updateDestination('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', base, 'actor-1')).ok).toBe(false);
  });
});
