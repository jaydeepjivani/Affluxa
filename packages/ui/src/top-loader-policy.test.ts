import { describe, expect, it } from 'vitest';
import { shouldTrackFetch, type FetchTrackInput } from './top-loader-policy';

function input(overrides: Partial<FetchTrackInput>): FetchTrackInput {
  return {
    sameOrigin: true,
    staticAsset: false,
    prefetch: false,
    rsc: false,
    action: false,
    eventTurn: false,
    gestureOpen: false,
    followUp: false,
    expectNavigation: false,
    seenNavigation: false,
    navigationCommitted: false,
    userFetchInFlight: false,
    ...overrides,
  };
}

describe('processing bar fetch tracking', () => {
  it('tracks the navigation request started by a click', () => {
    expect(shouldTrackFetch(input({ rsc: true, eventTurn: true }))).toBe(true);
    expect(shouldTrackFetch(input({ action: true, eventTurn: true }))).toBe(true);
  });

  it('ignores a full prefetch that looks like a navigation', () => {
    expect(
      shouldTrackFetch(input({ rsc: true, gestureOpen: true, seenNavigation: true })),
    ).toBe(false);
    expect(
      shouldTrackFetch(input({ rsc: true, gestureOpen: true, navigationCommitted: true })),
    ).toBe(false);
    expect(shouldTrackFetch(input({ rsc: true, gestureOpen: true }))).toBe(false);
  });

  it('still tracks router.refresh after a button fetch', () => {
    expect(shouldTrackFetch(input({ rsc: true, userFetchInFlight: true }))).toBe(true);
    expect(shouldTrackFetch(input({ rsc: true, followUp: true }))).toBe(true);
  });

  it('tracks the first request after Back', () => {
    expect(
      shouldTrackFetch(input({ rsc: true, expectNavigation: true, gestureOpen: true })),
    ).toBe(true);
  });

  it('ignores prefetch headers, static assets, and other origins', () => {
    expect(shouldTrackFetch(input({ rsc: true, eventTurn: true, prefetch: true }))).toBe(false);
    expect(shouldTrackFetch(input({ eventTurn: true, staticAsset: true }))).toBe(false);
    expect(shouldTrackFetch(input({ eventTurn: true, sameOrigin: false }))).toBe(false);
  });
});
