import { describe, expect, it } from 'vitest';
import {
  assertSingleFallback,
  businessDateForTimezone,
  normalizeRotatorSlug,
  validateRotatorDestinationWrite,
  validateRotatorWrite,
} from './rotators';

const rotatorId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const landingId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('M04.1 rotator validation', () => {
  it('accepts valid rotator writes and normalizes slug', () => {
    const result = validateRotatorWrite({
      name: 'US Offers',
      slug: 'US Offers!',
      status: 'active',
      timezone: 'America/New_York',
      campaign_ids: ['cccccccc-cccc-4ccc-8ccc-cccccccccccc'],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.slug).toBe('us-offers');
      expect(result.value.timezone).toBe('America/New_York');
    }
  });

  it('rejects invalid slug, timezone and blank name', () => {
    expect(validateRotatorWrite({ name: '', slug: 'x' }).ok).toBe(false);
    expect(
      validateRotatorWrite({
        name: 'X',
        slug: 'Bad_Slug',
        timezone: 'Not/AZone/ReallyInvalidXYZ',
      }).ok,
    ).toBe(false);
    expect(normalizeRotatorSlug(' Hello World ')).toBe('hello-world');
  });

  it('enforces destination weight/cap/fallback rules and blocks private hosts', () => {
    expect(
      validateRotatorDestinationWrite({
        rotator_id: rotatorId,
        landing_page_id: landingId,
        label: 'A',
        weight: 10,
        daily_cap: 5,
        destination_url: 'https://land.example.com/a',
      }).ok,
    ).toBe(true);

    expect(
      validateRotatorDestinationWrite({
        rotator_id: rotatorId,
        landing_page_id: landingId,
        label: 'A',
        weight: 0,
        destination_url: 'https://land.example.com/a',
      }).ok,
    ).toBe(false);

    expect(
      validateRotatorDestinationWrite({
        rotator_id: rotatorId,
        landing_page_id: landingId,
        label: 'Fallback',
        weight: 1,
        is_fallback: true,
        daily_cap: 10,
        destination_url: 'https://land.example.com/fb',
      }).ok,
    ).toBe(false);

    expect(
      validateRotatorDestinationWrite({
        rotator_id: rotatorId,
        landing_page_id: landingId,
        label: 'Bad',
        weight: 1,
        destination_url: 'http://insecure.example.com',
      }).ok,
    ).toBe(false);

    expect(
      validateRotatorDestinationWrite({
        rotator_id: rotatorId,
        landing_page_id: landingId,
        label: 'Private',
        weight: 1,
        destination_url: 'https://127.0.0.1/internal',
      }).ok,
    ).toBe(false);
  });

  it('allows only one fallback destination', () => {
    expect(
      assertSingleFallback([{ id: '1', is_fallback: true }], {
        id: '2',
        is_fallback: true,
      }).ok,
    ).toBe(false);
    expect(
      assertSingleFallback([{ id: '1', is_fallback: true }], {
        id: '1',
        is_fallback: true,
      }).ok,
    ).toBe(true);
  });

  it('resolves business date in rotator timezone', () => {
    // 2026-11-17 02:30 UTC => still 2026-11-16 in America/Los_Angeles
    expect(
      businessDateForTimezone(
        '2026-11-17T02:30:00.000Z',
        'America/Los_Angeles',
      ),
    ).toBe('2026-11-16');
    expect(
      businessDateForTimezone('2026-11-17T02:30:00.000Z', 'UTC'),
    ).toBe('2026-11-17');
  });
});
