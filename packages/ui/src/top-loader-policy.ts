/**
 * Decides which fetches keep the top Processing bar up.
 *
 * Next.js 16 full prefetches are ordinary RSC requests: they send `rsc: 1`
 * and omit the prefetch headers, because the payload matches a navigation.
 * A long gesture window was treating those prefetches as the click the user
 * just made, and the bar then waited on a history commit that never comes.
 */

export const QUIET_MS = 160;
export const ARM_CANCEL_MS = 500;
export const GESTURE_MS = 1500;
export const FOLLOW_MS = 400;
export const GIVE_UP_MS = 30000;

export type FetchTrackInput = {
  sameOrigin: boolean;
  staticAsset: boolean;
  prefetch: boolean;
  rsc: boolean;
  action: boolean;
  /** Click or submit handler is still on the stack (including its microtasks). */
  eventTurn: boolean;
  /** A click, submit, or back button happened recently. */
  gestureOpen: boolean;
  /** A normal fetch just finished; router.refresh() may follow immediately. */
  followUp: boolean;
  /** This gesture is a link, GET submit, or back button. */
  expectNavigation: boolean;
  /** An RSC/action request for this gesture is already in flight or done. */
  seenNavigation: boolean;
  /** Next already wrote history for this gesture. */
  navigationCommitted: boolean;
  /** A non-RSC request started by the user is still in flight. */
  userFetchInFlight: boolean;
};

export function shouldTrackFetch(input: FetchTrackInput): boolean {
  if (!input.sameOrigin || input.staticAsset || input.prefetch) return false;
  if (input.action) {
    return input.eventTurn || input.gestureOpen || input.followUp || input.userFetchInFlight;
  }
  if (input.rsc) {
    if (input.userFetchInFlight || input.followUp) return true;
    if (input.navigationCommitted || input.seenNavigation) return false;
    return input.eventTurn || (input.expectNavigation && input.gestureOpen);
  }
  return input.eventTurn || input.gestureOpen || input.followUp;
}
